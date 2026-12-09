import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { genres, utcDay } from '../src/lib/model';
import { summarize } from '../src/lib/stats';
import { catalog, catalogArtists, candidates, type Candidate } from '../src/server/catalog';
import { ROUND_MS, selection } from '../src/server/input';
import { edition, normalize } from '../src/server/normalize';
import { answerRound, gameStatus, openRound, roundSuggestions, startGame } from '../src/server/play';
import { buildGame, grade, lockScores, publicQuestion, suggest, type LockedQuestion } from '../src/server/questions';
import { game, history, limit, removeHistory } from '../src/server/store';

const one = (id: string, title: string, popularity?: number, detail = 'An artist · An album'): Candidate => ({
  id, title, detail, popularity, kind: 'songs', groups: [], titleAliases: [title], artistIds: [],
});
const mock = [one('one', 'Égalité', 10), one('two', 'Other', 100), one('three', 'Third', 200), one('four', 'Fourth', 500), one('five', 'Missing')];
const question = (answers = mock): LockedQuestion => ({
  id: 'demo', prompt: 'Music question?', category: 'songs', genre: 'mixed', context: '', answers, scores: lockScores(answers),
});

test('daily locks the same ten questions and scores for the same date', () => {
  const plan = selection({ mode: 'daily', rounds: 7, difficulty: 'hard', genres: ['rock'] });
  const a = buildGame(catalog, plan, 'daily:2026-12-08');
  const b = buildGame(catalog, plan, 'daily:2026-12-08');
  const different = buildGame(catalog, plan, 'daily:2026-12-09');
  assert.equal(a.length, 10);
  assert.equal(new Set(a.map(row => row.prompt)).size, 10);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.map(row => row.id), different.map(row => row.id));
  assert.ok(a.every(row => row.answers.length >= 6));
  assert.ok(!Object.hasOwn(publicQuestion(a[0]), 'scores'));
  assert.ok(!Object.hasOwn(publicQuestion(a[0]), 'answers'));
});

test('unlimited, all main genres, and curated artist each yield ten real questions', () => {
  assert.equal(buildGame(catalog, selection({ mode: 'unlimited' }), 'random').length, 10);
  for (const genre of Object.keys(genres)) {
    const rows = buildGame(catalog, selection({ mode: 'genre', genres: [genre] }), 'genre:' + genre);
    assert.equal(rows.length, 10, genre);
    for (const { answers } of rows) for (const answer of answers) assert.ok(answer.groups.every(group => catalog.albums.some(album => album.id === group && album.genre === genre)));
  }
  const frank = catalogArtists.find(artist => artist.title === 'Frank Ocean')!;
  const rows = buildGame(catalog, selection({ mode: 'artist', artist: frank.id }), 'artist');
  assert.equal(rows.length, 10);
  assert.ok(rows.every(row => row.answers.every(answer => answer.artistIds.includes(frank.id))));
});

test('release-year questions validate album dates; genre and answer-type filters are enforced', () => {
  const rows = buildGame(catalog, selection({ mode: 'genre', genres: ['hip hop'], decades: [2010], kinds: ['songs'] }), 'decades');
  assert.equal(rows.length, 10);
  assert.ok(rows.every(row => row.category === 'songs'));
  for (const row of rows) for (const answer of row.answers) for (const id of answer.groups) {
    const album = catalog.albums.find(item => item.id === id)!;
    assert.equal(album.genre, 'hip hop');
    assert.match(album.date, /^201\d/);
    const year = row.prompt.match(/released in (\d{4})\./)?.[1];
    if (year) assert.equal(album.date.slice(0, 4), year);
  }
  assert.throws(() => selection({ mode: 'genre' }), /Choose at least one genre/);
  assert.throws(() => selection({ mode: 'artist', artist: 'invalid' }), /Select an artist/);
});

test('scoring ranks measured listeners and uses a neutral estimate for missing data', () => {
  const scores = lockScores(mock);
  assert.equal(scores.one.points, 100);
  assert.equal(scores.four.points, 1);
  assert.deepEqual(scores.five, { points: 51, basis: 'estimate' });
  const tied = lockScores([one('a', 'A', 3), one('b', 'B', 3), one('c', 'C', 4), one('d', 'D', 5)]);
  assert.equal(tied.a.points, tied.b.points);
  assert.deepEqual(lockScores(mock), scores);
});

test('accent, punctuation, remaster and guest formatting normalize; typo requires confirmation', () => {
  assert.equal(normalize('Beyoncé!'), 'beyonce');
  assert.equal(edition('Album Name (Deluxe Edition)'), 'Album Name');
  assert.equal(edition('A Song (2016 Remastered)'), 'A Song');
  assert.equal(edition('A Song (feat. An Artist)'), 'A Song');
  assert.ok('points' in grade(question(), { text: 'eGALITE! (2016 Remastered)' }));
  assert.deepEqual(suggest(mock, 'egaltie').map(match => match.id), ['one']);
  assert.ok('choose' in grade(question(), { text: 'egaltie' }));
  const chosen = grade(question(), { id: 'one' });
  assert.equal('points' in chosen && chosen.points, 100);
  const rejected = grade(question(), { text: 'Made up song' });
  assert.equal('points' in rejected && rejected.points, 0);
});

test('duplicate song titles need disambiguation, even when just one artist qualifies', () => {
  const other = one('alternate', 'Égalité', undefined, 'Different artist · Other album');
  assert.ok('choose' in grade(question(), { text: 'Egalite' }, [other]));
  const decision = grade(question(), { id: 'alternate' }, [other]);
  assert.equal('points' in decision && decision.points, 0);
  const real = candidates(catalog.albums, 'songs', catalog.popularity);
  assert.ok(real.length > 750);
  assert.ok(real.every(candidate => candidate.detail.includes(' · ')));
});

test('server enforces ownership, cursor, duplicate submissions, time and completion', async () => {
  const guest = randomUUID();
  const another = randomUUID();
  const current = await startGame(guest, selection({ mode: 'daily' }));
  assert.equal(current.day, utcDay());
  assert.equal(current.question, undefined);
  assert.equal((await startGame(guest, selection({ mode: 'daily' }))).id, current.id);
  assert.notEqual((await startGame(another, selection({ mode: 'daily' }))).id, current.id);
  await assert.rejects(gameStatus(another, current.id), /could not|not found/);
  const before = Date.now();
  const opened = await openRound(guest, current.id, 0);
  assert.ok(opened.deadline! >= before + ROUND_MS);
  assert.ok(opened.deadline! <= Date.now() + ROUND_MS);
  assert.equal((await openRound(guest, current.id, 0)).deadline, opened.deadline);
  assert.deepEqual(await roundSuggestions(guest, current.id, 'a', 0), []);
  assert.equal((await answerRound(guest, current.id, 9, { pass: true })).game?.cursor, 0);
  assert.equal((await answerRound(guest, current.id, 0, { timedOut: true }, opened.deadline! - 100)).game?.cursor, 0);
  const expired = await answerRound(guest, current.id, 0, { pass: true }, opened.deadline!);
  assert.equal(expired.game?.grades[0]?.label, 'Time’s up');
  const second = await openRound(guest, current.id, 1);
  assert.ok(second.deadline);
  await Promise.all([answerRound(guest, current.id, 1, { pass: true }), answerRound(guest, current.id, 1, { pass: true })]);
  assert.equal((await gameStatus(guest, current.id)).cursor, 2);
  for (let index = 2; index < 10; index++) {
    await openRound(guest, current.id, index);
    await answerRound(guest, current.id, index, { pass: true });
  }
  const saved = await history(guest);
  assert.equal(saved.length, 1);
  assert.equal(saved[0].grades.length, 10);
  assert.equal(summarize(saved).current, 1);
  await removeHistory(guest);
  assert.deepEqual(await history(guest), []);
  assert.equal(await game(guest, current.id), undefined);
});

test('request budgets refuse repeated bursts', async () => {
  const token = 'test:' + randomUUID();
  await limit(token, 2);
  await limit(token, 2);
  await assert.rejects(limit(token, 2), /Slow down/);
});
