import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

test('migration isolates Songillion tables and RPCs, and preserves existing data', async () => {
  const db = await PGlite.create();
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      create table public.existing_app_data (value text);
      insert into public.existing_app_data values ('keep');
    `);
    await db.exec(await readFile('supabase/migrations/202612080001_songillion.sql', 'utf8'));
    const kept = await db.query<{ value: string }>('select value from public.existing_app_data');
    assert.deepEqual(kept.rows, [{ value: 'keep' }]);
    const rows = await db.query<{ relrowsecurity: boolean }>("select relrowsecurity from pg_class where relkind = 'r' and relname like 'songillion_%'");
    assert.equal(rows.rows.length, 4);
    assert.ok(rows.rows.every(row => row.relrowsecurity));
    for (const role of ['anon', 'authenticated']) {
      await db.exec('set role ' + role);
      await assert.rejects(db.query('select * from public.songillion_daily'), /permission denied/);
      await assert.rejects(db.query('select * from public.songillion_games'), /permission denied/);
      await assert.rejects(db.query("select public.songillion_take_limit('someone', 2, 60)"), /permission denied/);
      await assert.rejects(db.query('select * from public.songillion_daily_frequencies()'), /permission denied/);
      await assert.rejects(db.query("select public.songillion_delete_data('80000000-0000-0000-0000-000000000001')"), /permission denied/);
      await db.exec('reset role');
    }
    await db.exec('set role service_role');
    const sample = await db.query<{ allowed: boolean }>("select public.songillion_take_limit('test', 1, 60) as allowed");
    assert.equal(sample.rows[0].allowed, true);
    assert.equal((await db.query<{ allowed: boolean }>("select public.songillion_take_limit('test', 1, 60) as allowed")).rows[0].allowed, false);
    await db.query("insert into public.songillion_daily values ('2026-12-08', $1)", [JSON.stringify(Array(10).fill({}))]);
    await assert.rejects(db.query("insert into public.songillion_daily values ('2026-12-08', '[]')"), /check constraint/);
    await db.query("insert into public.songillion_games (id,player,day,state) values ('80000000-0000-0000-0000-000000000000','80000000-0000-0000-0000-000000000001','2026-12-08','{}')");
    await assert.rejects(db.query("insert into public.songillion_games (id,player,day,state) values ('80000000-0000-0000-0000-000000000002','80000000-0000-0000-0000-000000000001','2026-12-08','{}')"), /unique constraint/);
    const sampleState = JSON.stringify({ grades: [{ points: 55, question: { id: 'demo' }, answer: { id: 'answer-one' } }] });
    await db.query("update public.songillion_games set completed_at = now(), state = $1", [sampleState]);
    await db.query("insert into public.songillion_games (id,player,day,state,completed_at) values ('80000000-0000-0000-0000-000000000002','80000000-0000-0000-0000-000000000003','2026-12-08',$1,now())", [sampleState]);
    const frequency = await db.query<{ question_id: string; players: number }>('select * from public.songillion_daily_frequencies()');
    assert.equal(frequency.rows[0].question_id, 'demo');
    assert.equal(Number(frequency.rows[0].players), 2);
    await db.query("select public.songillion_delete_data('80000000-0000-0000-0000-000000000001')");
    assert.equal((await db.query('select * from public.songillion_games')).rows.length, 1);
    assert.equal((await db.query('select * from public.songillion_daily')).rows.length, 1);
  } finally {
    await db.close();
  }
});
