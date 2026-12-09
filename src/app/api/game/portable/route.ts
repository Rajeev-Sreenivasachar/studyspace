import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { browserSaveMode } from '@/lib/hosting';
import { utcDay } from '@/lib/model';
import { GET as get, POST as post } from '../[...action]/route';
import { Problem, readBody } from '@/server/input';
import { requireSameOrigin } from '@/server/session';
import { portableScope, sealGame, unsealGame } from '@/server/portable';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const readOnly = new Set(['state', 'suggest', 'artists', 'options', 'history']);
const writable = new Set(['start', 'round', 'answer', 'delete']);

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: NextRequest) {
  if (!browserSaveMode()) return json({ error: 'Browser save mode is unavailable.' }, 404);
  try {
    requireSameOrigin(request);
    const { path, body, token } = await readBody(request, 660_000);
    if (typeof path !== 'string' || path.length > 420 || !/^[a-z]+(?:\/[0-9a-f-]+)?(?:\?.*)?$/i.test(path)) {
      throw new Problem(400, 'Invalid game route.');
    }
    const innerUrl = new URL('/api/game/' + path, request.url);
    const action = innerUrl.pathname.slice('/api/game/'.length).split('/');
    if (!readOnly.has(action[0]) && !writable.has(action[0])) throw new Problem(404, 'That route does not exist.');

    const saved = typeof token === 'string' ? unsealGame(token) : undefined;
    if (['state', 'suggest', 'round', 'answer'].includes(action[0]) && !saved) {
      throw new Problem(404, 'This browser save has expired. Start a fresh game.');
    }
    if (action[0] === 'history') return json({ history: [] });
    if (action[0] === 'delete') return json({ deleted: true });

    const player = saved?.player ?? randomUUID();
    const startingNew = action[0] === 'start' && (saved?.day !== utcDay() || (body as { mode?: unknown })?.mode !== 'daily');
    const games = new Map(saved && !startingNew ? [[saved.id, saved]] : []);
    return await portableScope.run({ player, games }, async () => {
      const headers = new Headers(request.headers);
      headers.delete('content-length');
      const isRead = readOnly.has(action[0]);
      const inner = new NextRequest(innerUrl, {
        method: isRead ? 'GET' : 'POST',
        headers,
        ...(isRead ? {} : { body: JSON.stringify(body ?? {}) }),
      });
      const route = { params: Promise.resolve({ action }) };
      const response = await (isRead ? get(inner, route) : post(inner, route));
      const data = await response.json();
      if (!response.ok) return json(data, response.status);
      const id = data.game?.id ?? data.id;
      const current = !isRead && typeof id === 'string' ? games.get(id) : undefined;
      return json(current ? { ...data, browserSave: { id, mode: current.state.mode, token: sealGame(current) } } : data);
    });
  } catch (error) {
    if (error instanceof Problem) return json({ error: error.message }, error.status);
    console.error('Songillion browser save request failed', error instanceof Error ? error.name : 'StorageError');
    return json({ error: 'The game could not connect. Please try again.' }, 503);
  }
}
