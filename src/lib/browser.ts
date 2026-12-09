import { modes, utcDay, type GameView, type History, type Mode } from './model';

const dataKey = 'songillion.history.v1';
const activeKey = 'songillion.round.';
const saveKey = 'songillion.save.';
const reportsKey = 'songillion.reports';
export const motionKey = 'songillion.motion.v1';

type BrowserSave = { id: string; mode: Mode; token: string };
const temporary = new Map<Mode, BrowserSave>();

function savedGame(mode: Mode): BrowserSave | undefined {
  try {
    const stored = localStorage.getItem(saveKey + mode);
    if (stored) return JSON.parse(stored) as BrowserSave;
  } catch { /* Use the current tab if local storage is unavailable. */ }
  return temporary.get(mode);
}

function persistSave(save: BrowserSave) {
  temporary.set(save.mode, save);
  try { localStorage.setItem(saveKey + save.mode, JSON.stringify(save)); }
  catch { /* The active game remains playable in the current tab. */ }
}

export function usesBrowserSaves() {
  return document.documentElement.dataset.browserSave === 'true';
}

export async function api<T>(path: string, body?: object, signal?: AbortSignal): Promise<T> {
  const browserSave = usesBrowserSaves();
  const mode = (body as { mode?: Mode })?.mode;
  if (browserSave && path === 'start' && mode === 'daily') {
    const completed = localHistory().find(entry => entry.day === utcDay());
    if (completed) {
      const { id, day, grades, total, rounds } = completed;
      return { id, day, mode, grades, total, rounds, cursor: rounds, finished: true, saved: true, serverNow: Date.now() } as T;
    }
  }
  if (browserSave && path === 'report') {
    const message = (body as { message?: string })?.message?.trim() ?? '';
    if (message.length < 5 || message.length > 600) throw new Error('Write between 5 and 600 characters.');
    try {
      const reports = JSON.parse(localStorage.getItem(reportsKey) || '[]') as object[];
      localStorage.setItem(reportsKey, JSON.stringify([...reports.slice(-24), { ...body, message }]));
    } catch { throw new Error('This browser could not save your note.'); }
    return { saved: true, deviceOnly: true } as T;
  }
  const id = path.split('?')[0].split('/')[1];
  const saved = path === 'start' && mode ? savedGame(mode)
    : id ? modes.map(item => savedGame(item.id)).find(item => item?.id === id) : undefined;
  const payload = browserSave ? { path, body, token: saved?.token } : body;
  const response = await fetch('/api/game/' + (browserSave ? 'portable' : path), payload === undefined ? { signal } : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error || 'The game could not connect. Try again.');
  if (result.browserSave) persistSave(result.browserSave);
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
  temporary.clear();
  localStorage.removeItem(dataKey);
  localStorage.removeItem(reportsKey);
  for (const { id } of modes) {
    localStorage.removeItem(activeKey + id);
    localStorage.removeItem(saveKey + id);
  }
  localStorage.removeItem(motionKey);
}
