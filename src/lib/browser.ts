import type { GameView, History, Mode } from './model';

const dataKey = 'songillion.history.v1';
const activeKey = 'songillion.round.';
export const motionKey = 'songillion.motion.v1';

export async function api<T>(path: string, body?: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api/game/' + path, body === undefined ? { signal } : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error || 'The game could not connect. Try again.');
  return result as T;
}

export function localHistory(): History[] {
  try { return JSON.parse(localStorage.getItem(dataKey) || '[]') as History[]; }
  catch { return []; }
}

export function mergeHistory(current: History[], previous: History[]) {
  return [...new Map([...previous, ...current].map(game => [game.id, game])).values()]
    .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 100);
}

export function rememberGame(game: GameView) {
  try {
    if (game.finished) {
      localStorage.removeItem(activeKey + game.mode);
      const result: History = {
        id: game.id, mode: game.mode, day: game.day, date: new Date().toISOString(),
        total: game.total, rounds: game.rounds, grades: game.grades,
        questions: game.grades.flatMap(grade => grade.question ? [grade.question] : []),
      };
      localStorage.setItem(dataKey, JSON.stringify(mergeHistory([result], localHistory())));
    } else {
      localStorage.setItem(activeKey + game.mode, game.id);
    }
  } catch { /* Private browsing can disable storage. */ }
}

export function activeGame(mode: Mode) {
  try { return localStorage.getItem(activeKey + mode); }
  catch { return null; }
}

export function clearLocalData() {
  localStorage.removeItem(dataKey);
  for (const mode of ['daily', 'unlimited', 'artist', 'genre']) localStorage.removeItem(activeKey + mode);
  localStorage.removeItem(motionKey);
}
