import { genres, kinds, type Difficulty, type Selection } from '@/lib/model';
import { subgenres } from './catalog';
import { idPattern } from './normalize';

export class Problem extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

export const ROUNDS = 10;
export const ROUND_MS = 20_000;
export const supportedModes = ['daily', 'unlimited', 'artist', 'genre'] as const;
export const allowedGenres = [...Object.keys(genres), ...subgenres];
const difficulties: Difficulty[] = ['easy', 'standard', 'hard'];

export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Problem(400, 'Invalid request.');
  return value as Record<string, unknown>;
}

function includes<T>(values: readonly T[], value: unknown): value is T {
  return values.includes(value as T);
}

export function selection(body: Record<string, unknown>): Selection {
  const mode = body.mode;
  if (!includes(supportedModes, mode)) throw new Problem(400, 'Choose a game mode.');
  const difficulty = includes(difficulties, body.difficulty) ? body.difficulty : 'standard';
  const filter = <T,>(value: unknown, allowed: readonly T[]) =>
    Array.isArray(value) ? [...new Set(value.filter((item): item is T => includes(allowed, item)))].slice(0, 12) : [];
  const selectedKinds = filter(body.kinds, kinds);
  const selectedGenres = filter(body.genres, allowedGenres);
  const decades = filter(body.decades, [1970, 1980, 1990, 2000, 2010, 2020]);
  const artist = typeof body.artist === 'string' && idPattern.test(body.artist) ? body.artist.toLowerCase() : null;
  if (mode === 'artist' && !artist) throw new Problem(400, 'Select an artist from the search results.');
  if (mode === 'genre' && !selectedGenres.length) throw new Problem(400, 'Choose at least one genre.');
  return {
    mode, rounds: ROUNDS, difficulty: mode === 'daily' ? 'standard' : difficulty,
    genres: mode === 'daily' || mode === 'artist' ? [] : selectedGenres,
    decades: mode === 'daily' || mode === 'artist' ? [] : decades,
    kinds: mode === 'daily' || mode === 'artist' || !selectedKinds.length ? [...kinds] : selectedKinds,
    artists: mode === 'artist' && artist ? [artist] : [],
  };
}

export async function readBody(request: Request, bytes = 4096) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw new Problem(415, 'Expected JSON.');
  const reader = request.body?.getReader();
  if (!reader) throw new Problem(400, 'Missing request body.');
  const decoder = new TextDecoder();
  let length = 0;
  let text = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > bytes) {
        await reader.cancel();
        throw new Problem(413, 'Request is too large.');
      }
      text += decoder.decode(value, { stream: true });
    }
    return object(JSON.parse(text + decoder.decode()));
  } catch (error) {
    if (error instanceof Problem) throw error;
    throw new Problem(400, 'Invalid JSON.');
  } finally {
    reader.releaseLock();
  }
}
