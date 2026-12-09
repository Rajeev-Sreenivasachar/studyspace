import { createClient } from '@supabase/supabase-js';
import type { Grade, History, Mode } from '@/lib/model';
import type { Frequencies, LockedQuestion } from './questions';
import { Problem } from './input';
import { portableScope } from './portable';

export type GameState = {
  mode: Mode;
  questions?: LockedQuestion[];
  grades: Grade[];
  deadline: number | null;
};
export type GameRecord = {
  id: string; player: string; day: string | null; version: number; state: GameState; completed_at: string | null;
};
type Report = { player: string; context: object; message: string };
type Table<Row> = { Row: Row; Insert: Row; Update: Partial<Row>; Relationships: [] };
type Database = {
  public: {
    Tables: {
      songillion_daily: Table<{ day: string; questions: LockedQuestion[] }>;
      songillion_games: Table<GameRecord>;
      songillion_reports: Table<Report>;
    };
    Views: Record<never, never>;
    Functions: {
      songillion_take_limit: { Args: { p_bucket: string; p_limit: number; p_seconds: number }; Returns: boolean };
      songillion_daily_frequencies: { Args: Record<never, never>; Returns: { question_id: string; answer_id: string; players: number }[] };
      songillion_delete_data: { Args: { p_player: string }; Returns: undefined };
    };
  };
};

function connection() {
  if (portableScope.getStore()) return null;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && key) return createClient<Database>(url, key, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } });
  if (process.env.VERCEL || key) throw new Problem(503, 'Game storage is unavailable. Please try again later.');
  return null;
}

type Memory = {
  games: Map<string, GameRecord>;
  days: Map<string, LockedQuestion[]>;
  reports: Report[];
  limits: Map<string, { until: number; hits: number }>;
};
const shared = globalThis as typeof globalThis & { songillionStore?: Memory };
const memory: Memory = shared.songillionStore ??= { games: new Map(), days: new Map(), reports: [], limits: new Map() };
const currentGames = () => portableScope.getStore()?.games ?? memory.games;

export async function daily(day: string, build?: () => Promise<LockedQuestion[]>): Promise<LockedQuestion[] | undefined> {
  const db = connection();
  if (!db) {
    if (!memory.days.has(day) && build) {
      const snapshot = await build();
      if (!memory.days.has(day)) memory.days.set(day, snapshot);
    }
    return memory.days.get(day);
  }
  const existing = await db.from('songillion_daily').select('questions').eq('day', day).maybeSingle();
  if (existing.error) throw existing.error;
  if (existing.data || !build) return existing.data?.questions;
  const generated = await build();
  const stored = await db.from('songillion_daily').upsert({ day, questions: generated }, { onConflict: 'day', ignoreDuplicates: true });
  if (stored.error) throw stored.error;
  const latest = await db.from('songillion_daily').select('questions').eq('day', day).single();
  if (latest.error) throw latest.error;
  return latest.data.questions;
}

export async function game(player: string, id: string): Promise<GameRecord | undefined> {
  const db = connection();
  if (!db) {
    const existing = currentGames().get(id);
    return existing?.player === player ? existing : undefined;
  }
  const result = await db.from('songillion_games').select('id,player,day,version,state,completed_at').eq('player', player).eq('id', id).maybeSingle();
  if (result.error) throw result.error;
  return (result.data as GameRecord | null) ?? undefined;
}

export async function addGame(record: GameRecord): Promise<GameRecord> {
  const db = connection();
  if (!db) {
    const games = currentGames();
    const existing = record.day && [...games.values()].find(row => row.player === record.player && row.day === record.day);
    if (existing) return existing;
    games.set(record.id, record);
    return record;
  }
  const result = await db.from('songillion_games').insert(record);
  if (!result.error) return record;
  if (result.error.code !== '23505' || !record.day) throw result.error;
  const existing = await db.from('songillion_games').select('id,player,day,version,state,completed_at').eq('player', record.player).eq('day', record.day).single();
  if (existing.error) throw existing.error;
  return existing.data as GameRecord;
}

export async function saveGame(previous: GameRecord, change: Pick<GameRecord, 'state' | 'completed_at'>) {
  const db = connection();
  const next = { ...previous, ...change, version: previous.version + 1 };
  if (!db) {
    const games = currentGames();
    if (games.get(previous.id)?.version !== previous.version) return undefined;
    games.set(next.id, next);
    return next;
  }
  const result = await db.from('songillion_games').update({ ...change, version: next.version })
    .eq('player', previous.player).eq('id', previous.id).eq('version', previous.version).select('id').maybeSingle();
  if (result.error) throw result.error;
  return result.data ? next : undefined;
}

export function totalScore(grades: Grade[]) {
  return grades.reduce((sum, grade) => sum + grade.points, 0);
}

export async function history(player: string): Promise<History[]> {
  const db = connection();
  let rows: GameRecord[];
  if (db) {
    const result = await db.from('songillion_games').select('id,player,day,version,state,completed_at')
      .eq('player', player).not('completed_at', 'is', null).order('completed_at', { ascending: false }).limit(100);
    if (result.error) throw result.error;
    rows = result.data as GameRecord[];
  } else {
    rows = [...memory.games.values()].filter(row => row.player === player && row.completed_at)
      .sort((a, b) => b.completed_at!.localeCompare(a.completed_at!)).slice(0, 100);
  }
  return rows.map(row => ({
    id: row.id, mode: row.state.mode, date: row.completed_at!, day: row.day ?? undefined,
    total: totalScore(row.state.grades), grades: row.state.grades, rounds: row.state.grades.length,
    questions: [],
  }));
}

export async function removeHistory(player: string) {
  const db = connection();
  if (!db) {
    for (const [id, row] of memory.games) if (row.player === player) memory.games.delete(id);
    memory.reports = memory.reports.filter(report => report.player !== player);
    return;
  }
  const result = await db.rpc('songillion_delete_data', { p_player: player });
  if (result.error) throw result.error;
}

export async function playerFrequencies(): Promise<Record<string, Frequencies>> {
  const db = connection();
  if (!db) return {};
  const result = await db.rpc('songillion_daily_frequencies');
  if (result.error) throw result.error;
  const values: Record<string, Frequencies> = Object.create(null);
  for (const row of result.data ?? []) {
    if (row.question_id && row.answer_id) {
      const counts = values[row.question_id] ??= Object.create(null);
      counts[row.answer_id] = Number(row.players);
    }
  }
  return values;
}

export async function writeReport(report: Report) {
  if (portableScope.getStore()) return;
  const db = connection();
  if (!db) {
    memory.reports.push(report);
    console.info('Songillion local feedback', JSON.stringify(report.context));
    return;
  }
  const result = await db.from('songillion_reports').insert(report);
  if (result.error) throw result.error;
}

export async function limit(key: string, max: number, seconds = 60) {
  const db = connection();
  if (db) {
    const result = await db.rpc('songillion_take_limit', { p_bucket: key, p_limit: max, p_seconds: seconds });
    if (result.error) throw result.error;
    if (!result.data) throw new Problem(429, 'Slow down for a moment and try again.');
    return;
  }
  const now = Date.now();
  const bucket = memory.limits.get(key);
  if (bucket && bucket.until > now) {
    if (bucket.hits >= max) throw new Problem(429, 'Slow down for a moment and try again.');
    bucket.hits++;
    return;
  }
  if (memory.limits.size >= 2000) {
    for (const [id, value] of memory.limits) if (value.until <= now) memory.limits.delete(id);
    if (memory.limits.size >= 2000) throw new Problem(429, 'Game traffic is high. Please try again shortly.');
  }
  memory.limits.set(key, { until: now + seconds * 1000, hits: 1 });
}
