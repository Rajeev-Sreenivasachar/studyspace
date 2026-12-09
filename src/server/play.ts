import { randomUUID } from 'node:crypto';
import { utcDay, type GameView, type Grade, type Selection } from '@/lib/model';
import { candidates, catalog } from './catalog';
import { Problem, ROUNDS, ROUND_MS } from './input';
import { catalogForArtist } from './musicbrainz';
import { portableScope } from './portable';
import { buildGame, grade, publicQuestion, suggest, type AnswerInput, type LockedQuestion } from './questions';
import { addGame, daily, game, playerFrequencies, saveGame, totalScore, type GameRecord } from './store';

const globalCandidates = {
  songs: candidates(catalog.albums, 'songs', catalog.popularity),
  albums: candidates(catalog.albums, 'albums', catalog.popularity),
  artists: candidates(catalog.albums, 'artists', catalog.popularity),
};

async function questions(record: GameRecord): Promise<LockedQuestion[]> {
  if (record.completed_at) return [];
  const result = record.state.questions ?? (record.day ? await daily(record.day) : undefined);
  if (!result) throw new Problem(503, 'The questions could not be loaded.');
  return result;
}

export async function view(record: GameRecord, locked?: LockedQuestion[]): Promise<GameView> {
  const { grades, mode, deadline } = record.state;
  const active = deadline && !record.completed_at ? (locked ?? await questions(record))[grades.length] : undefined;
  return {
    id: record.id, mode, day: record.day || undefined, question: active ? publicQuestion(active) : undefined,
    grades, total: totalScore(grades), rounds: ROUNDS, cursor: grades.length,
    finished: Boolean(record.completed_at), saved: true, deadline: active ? deadline ?? undefined : undefined, serverNow: Date.now(),
  };
}

export async function startGame(player: string, selection: Selection) {
  const id = randomUUID();
  let locked: LockedQuestion[] | undefined;
  const day = selection.mode === 'daily' ? utcDay() : null;
  if (day) {
    const existing = await daily(day, async () => buildGame(catalog, selection, 'daily:' + day, await playerFrequencies()));
    if (portableScope.getStore()) locked = existing;
  } else {
    let source = catalog;
    if (selection.mode === 'artist') {
      try {
        source = await catalogForArtist(selection.artists[0]);
      } catch {
        throw new Problem(503, 'MusicBrainz is busy. Try again shortly or pick an artist in the starter catalog.');
      }
    }
    locked = buildGame(source, selection, id);
    if (locked.length !== ROUNDS) {
      throw new Problem(422, selection.mode === 'artist'
        ? 'This artist has too few verified answers for a full set. Try another artist.'
        : 'That mix has too few verified answers. Try more genres or fewer filters.');
    }
  }
  const record = await addGame({ id, player, day, state: { mode: selection.mode, questions: locked, grades: [], deadline: null }, version: 0, completed_at: null });
  return view(record, locked);
}

async function load(player: string, id: string) {
  const record = await game(player, id);
  if (!record) throw new Problem(404, 'This game was not found on this device.');
  return record;
}

export async function gameStatus(player: string, id: string) {
  const record = await load(player, id);
  return view(record);
}

export async function openRound(player: string, id: string, cursor: number) {
  const record = await load(player, id);
  if (record.completed_at || record.state.deadline || cursor !== record.state.grades.length) return view(record);
  const locked = await questions(record);
  const changed = await saveGame(record, { state: { ...record.state, deadline: Date.now() + ROUND_MS }, completed_at: null });
  return view(changed ?? await load(player, id), locked);
}

export async function roundSuggestions(player: string, id: string, query: string, cursor: number) {
  const record = await load(player, id);
  const { deadline, grades } = record.state;
  if (!deadline || deadline <= Date.now() || cursor !== grades.length) return [];
  const locked = await questions(record);
  const question = locked[cursor];
  if (!question) return [];
  // Search the same catalog for all prompts so suggestions do not give away which answers qualify.
  const byId = new Map([...globalCandidates[question.category], ...locked
    .filter(row => row.category === question.category).flatMap(round => round.answers)].map(answer => [answer.id, answer]));
  return suggest([...byId.values()], query);
}

const expiredGrade: Grade = { points: 0, label: 'Time’s up', reason: 'The 20-second round ended.' };

export async function answerRound(player: string, id: string, cursor: number, input: AnswerInput & { timedOut?: boolean }, receivedAt = Date.now()) {
  const record = await load(player, id);
  const state = record.state;
  if (record.completed_at || !state.deadline || cursor !== state.grades.length) return { game: await view(record) };
  const locked = await questions(record);
  const question = locked[cursor];
  if (input.timedOut && receivedAt < state.deadline) return { game: await view(record, locked) };
  const decision = receivedAt >= state.deadline ? expiredGrade : grade(question, input, globalCandidates[question.category]);
  if ('choose' in decision) return { choose: decision.choose, reason: decision.reason };
  const grades = [...state.grades, { ...decision, question: publicQuestion(question) }];
  const finished = grades.length === ROUNDS;
  const next = await saveGame(record, {
    state: { ...state, questions: finished ? undefined : state.questions, grades, deadline: null },
    completed_at: finished ? new Date(receivedAt).toISOString() : null,
  });
  return { game: await view(next ?? await load(player, id), locked) };
}
