import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import type { NextRequest, NextResponse } from 'next/server';
import { Problem } from './input';
import { idPattern } from './normalize';
import { deploymentSecret, portableScope } from './portable';

const local = globalThis as typeof globalThis & { songillionSessionKey?: string };
const cookie = 'songillion_guest';

function sign(value: string) {
  const key = portableScope.getStore() ? deploymentSecret() :
    process.env.SONGILLION_SESSION_SECRET || (process.env.VERCEL ? '' : (local.songillionSessionKey ??= randomBytes(32).toString('hex')));
  if (key.length < 32) throw new Problem(503, 'Guest sessions are temporarily unavailable.');
  return createHmac('sha256', key).update(value).digest('hex');
}

export function fingerprint(ip: string) {
  return sign('ip:' + ip);
}

export function session(request: NextRequest) {
  const scope = portableScope.getStore();
  if (scope) return { id: scope.player, fresh: false };
  const [id, signature] = request.cookies.get(cookie)?.value.split('.') ?? [];
  if (id && signature && idPattern.test(id) && /^[0-9a-f]{64}$/.test(signature)) {
    const expected = sign('guest:' + id);
    if (timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(signature, 'hex'))) return { id, fresh: false };
  }
  return { id: randomUUID(), fresh: true };
}

export function attach(response: NextResponse, guest: { id: string; fresh: boolean }) {
  if (guest.fresh) response.cookies.set(cookie, guest.id + '.' + sign('guest:' + guest.id), {
    httpOnly: true, sameSite: 'lax', secure: Boolean(process.env.VERCEL), path: '/', maxAge: 60 * 60 * 24 * 365,
  });
  return response;
}

export function requireSameOrigin(request: NextRequest) {
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') throw new Problem(403, 'Open the game directly to continue.');
  const origin = request.headers.get('origin');
  if (origin && new URL(origin).host !== (request.headers.get('host') ?? request.nextUrl.host)) {
    throw new Problem(403, 'Open the game directly to continue.');
  }
}
