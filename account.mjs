import {createHash} from 'node:crypto'
const [, ,role,group,...parts]=process.argv
const name=parts.join(' ').trim().replace(/\s+/g,' ')
if(!['student','coach','manager','admin'].includes(role)||!name||!(role==='student'?/^\d{5}$/.test(group):group==='staff'))throw Error('node account.mjs student 12345 "Full name" OR node account.mjs coach staff "Coach name"')
const hash=createHash('sha256').update(group+'-'+name.normalize('NFC').toLowerCase()).digest('hex').slice(0,48)
console.log('b'+hash+'@bca.invalid')
console.log(`begin;
insert into public.bca_people(id,name,role) values ('USER_UUID','${name.replaceAll("'","''")}','${role}');
${role==='student'?"insert into public.bca_work(code,id) values ('"+group+"','USER_UUID');":""}
commit;`)
