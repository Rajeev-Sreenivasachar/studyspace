import { AsyncLocalStorage } from 'node:async_hooks';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import type { GameRecord } from './store';

type BrowserSave = { expires: number; game: GameRecord };
type BrowserScope = { player: string; games: Map<string, GameRecord> };

export const portableScope = new AsyncLocalStorage<BrowserScope>();
const context = Buffer.from('songillion.browser-save.v1');
const MAX_TOKEN = 650_000;
const MAX_INFLATED = 2_000_000;
const lifetime = 14 * 24 * 60 * 60 * 1000;
const testKey = randomBytes(32).toString('hex');

export function deploymentSecret() {
  return process.env.SONGILLION_SESSION_SECRET || process.env.SONGILLION_DEPLOY_KEY || testKey;
}

function storageKey() {
  return createHash('sha256').update(deploymentSecret()).update(context).digest();
}

export function sealGame(game: GameRecord, now = Date.now()) {
  const input = deflateRawSync(JSON.stringify({ game, expires: now + lifetime } satisfies BrowserSave));
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', storageKey(), nonce);
  cipher.setAAD(context);
  const encrypted = Buffer.concat([cipher.update(input), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), encrypted]).toString('base64url');
}

export function unsealGame(token: string, now = Date.now()): GameRecord | undefined {
  if (token.length < 39 || token.length > MAX_TOKEN || !/^[A-Za-z0-9_-]+$/.test(token)) return;
  try {
    const packet = Buffer.from(token, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', storageKey(), packet.subarray(0, 12));
    decipher.setAAD(context);
    decipher.setAuthTag(packet.subarray(12, 28));
    const raw = Buffer.concat([decipher.update(packet.subarray(28)), decipher.final()]);
    const result: BrowserSave = JSON.parse(inflateRawSync(raw, { maxOutputLength: MAX_INFLATED }).toString('utf8'));
    if (result.expires > now) return result.game;
  } catch {
    return undefined;
  }
}
