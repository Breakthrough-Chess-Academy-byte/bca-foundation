import {PGlite} from '@electric-sql/pglite'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const db=new PGlite()
await db.exec(`create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;grant usage on schema auth to authenticated;create publication supabase_realtime;`)
await db.exec(fs.readFileSync('schema.sql','utf8'))
const uid=i=>'00000000-0000-4000-8000-00000000000'+i
for(const [i,r] of ['coach','student','student','manager','admin','coach'].entries())
 await db.exec(`insert into auth.users values ('${uid(i)}');insert into bca_people values ('${uid(i)}','name${i}','${r}');`)
const login=i=>db.exec(`set role authenticated;set test.uid='${uid(i)}'`)
await login(0)
await db.exec(`insert into bca_rooms(code,owner_id,title) values ('12345','${uid(0)}','group');select bca_save('12345','{"hw":[1],"i":5}'); reset role;insert into bca_work(code,id) values ('12345','${uid(1)}'),('12345','${uid(2)}')`)
const rows=async t=>(await db.query('select * from '+t)).rows
await login(1)
assert.equal((await rows('bca_work')).length,1)
await db.exec(`select bca_save('12345','{"p":{"tot":7},"hw":[]}')`)
assert.deepEqual((await rows('bca_rooms'))[0].cfg.hw,[1])
for(const q of ["update bca_people set role='admin'","update bca_rooms set title='x'","select bca_save('44444','{}')"])await assert.rejects(db.exec(q))
await login(5)
assert.equal((await rows('bca_rooms')).length,0)
for(const i of [0,3,4]){
 await login(i)
 assert.equal((await rows('bca_work')).find(w=>w.id===uid(1)).p.tot,7)
}
await db.exec('set role anon')
await assert.rejects(rows('bca_work'))
console.log('RLS OK')
await db.close()

