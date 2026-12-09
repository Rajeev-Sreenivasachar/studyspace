import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { selection } from '../src/server/input';
import { answerRound, openRound, startGame } from '../src/server/play';
import { portableScope, sealGame, unsealGame } from '../src/server/portable';
import type { GameRecord } from '../src/server/store';

test('encrypted saves carry a locked Daily game into fresh requests', async () => {
  const player = randomUUID();
  const first = { player, games: new Map<string, GameRecord>() };
  const created = await portableScope.run(first, () => startGame(player, selection({ mode: 'daily' })));
  const record = first.games.get(created.id)!;
  assert.equal(record.state.questions?.length, 10);
  const now = Date.now();
  const token = sealGame(record, now);
  assert.ok(token.length < 650_000);
  const changed = (token[50] === 'A' ? 'B' : 'A');
  assert.equal(unsealGame(token.slice(0, 50) + changed + token.slice(51)), undefined);
  assert.equal(unsealGame(token, now + 15 * 86400000), undefined);
  const second = { player, games: new Map([[record.id, unsealGame(token)!]]) };
  const question = await portableScope.run(second, () => openRound(player, record.id, 0));
  const progress = unsealGame(sealGame(second.games.get(record.id)!))!;
  const third = { player, games: new Map([[record.id, progress]]) };
  const result = await portableScope.run(third, () => answerRound(player, record.id, 0, { pass: true }, question.deadline!));
  assert.equal(result.game?.grades[0].label, 'Time’s up');
  assert.equal(record.state.grades.length, 0);
});
