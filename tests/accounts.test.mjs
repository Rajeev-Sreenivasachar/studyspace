import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

test('accounts migration is idempotent and isolates profiles and revisioned state',async()=>{
  const db=new PGlite();
  try{
    await db.exec(`create role anon; create role authenticated; create schema auth;
      create table auth.users(id uuid primary key,raw_user_meta_data jsonb);
      create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to authenticated,anon; grant execute on function auth.uid() to authenticated,anon;`);
    const migration=readFileSync(new URL('../supabase/migrations/202609080001_accounts.sql',import.meta.url),'utf8');
    await db.exec(migration);await db.exec(migration);
    const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222';
    await db.query('insert into auth.users values ($1,$2),($3,$4)',[a,{username:' Student_A '},b,{username:'student_b'}]);
    assert.equal((await db.query('select username from public.profiles where id=$1',[a])).rows[0].username,'student_a');
    await assert.rejects(db.query('insert into auth.users values ($1,$2)',['33333333-3333-4333-8333-333333333333',{username:'STUDENT_A'}]),/unique|duplicate/i);
    await db.exec(`set role authenticated; set request.jwt.claim.sub='${a}';`);
    assert.equal((await db.query('select * from public.profiles')).rows.length,1);
    assert.equal((await db.query('select * from public.profiles where id=$1',[b])).rows.length,0);
    await assert.rejects(db.query('update public.profiles set id=$1',[b]),/permission denied/i);
    const doc={schemaVersion:5,appState:{version:5,notes:[{id:'legacy-note',text:'Preserve me'}]}};
    const saved=await db.query('select * from public.studyspace_save_state($1,$2)',[0,doc]);assert.equal(Number(saved.rows[0].revision),1);
    await assert.rejects(db.query('select * from public.studyspace_save_state($1,$2)',[0,doc]),/Revision conflict/);
    await assert.rejects(db.query('update public.studyspace_state set revision=20'),/permission denied/i);
    await db.exec(`set request.jwt.claim.sub='${b}';`);
    assert.equal((await db.query('select * from public.studyspace_state')).rows.length,0);
    assert.equal((await db.query('update public.profiles set username=$1 where id=$2 returning *',['stolen',a])).rows.length,0);
    await db.exec(`set request.jwt.claim.sub='';`);
    await assert.rejects(db.query('select * from public.studyspace_save_state($1,$2)',[0,doc]),/Authentication required/);
    await db.exec('reset role; set role anon;');
    await assert.rejects(db.query('select * from public.profiles'),/permission denied/i);
    await assert.rejects(db.query('select * from public.studyspace_save_state($1,$2)',[0,doc]),/permission denied/i);
  }finally{await db.close();}
});
