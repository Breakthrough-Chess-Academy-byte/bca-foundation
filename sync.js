import {createClient} from '@supabase/supabase-js'
import {url,key} from './config.js'
const db=createClient(url,key,{auth:{persistSession:false,detectSessionInUrl:false}})
let me, busy=false, refresh=()=>{}, pending={}, scope='guest'
export const LS={
 get(k,d){if(!me)return d;try{return JSON.parse(localStorage.getItem(scope+':'+k))??d}catch{return d}},
 set(k,v){if(!me)return;try{localStorage.setItem(scope+':'+k,JSON.stringify(v))}catch{notice('تعذّر الحفظ المحلي')}}
}
function notice(msg){document.getElementById('sync').textContent=msg}
async function read(q){const {data,error}=await q;if(error)throw error;return data}
async function drain(){
 if(busy||!me)return
 busy=true
 try{
  for(const g of Object.keys(pending)){
   const patch=pending[g]
   await read(db.rpc('bca_save',{g,patch}))
   if(pending[g]===patch)delete pending[g]
   LS.set('queue',pending)
  }
  notice('')
 }catch{notice('لم يكتمل الحفظ • ستتم إعادة المحاولة')}
 finally{busy=false}
}
function save(g,patch){
 if(!me||!g)return
 pending[g]={...pending[g],...patch}
 LS.set('queue',pending)
 drain()
}
setInterval(()=>{if(Object.keys(pending).length)drain()},3000)
window.addEventListener('online',async()=>{await drain();refresh()})
export async function createGroup(code,title){
 await read(db.from('bca_rooms').insert({code,title,owner_id:me.id}))
}
export async function login(name,password,code,phone){
 if(me)return
 const alias=(code||'staff')+'-'+name.trim().normalize('NFC').toLowerCase()
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(alias))
 const email='b'+Array.from(new Uint8Array(bytes).slice(0,24),x=>x.toString(16).padStart(2,'0')).join('')+'@bca.invalid'
 const {user}=await read(db.auth.signInWithPassword({email,password}))
 const person=await read(db.from('bca_people').select().eq('id',user.id).single())
 if((person.role==='student')!==!!code||person.name!==name)throw Error()
 const rooms=await read(db.from('bca_rooms').select().order('code'))
 if(code&&!rooms.some(r=>r.code===code))throw Error()
 const work=code?await read(db.from('bca_work').select('p').eq('code',code).eq('id',user.id).single()):null
 me=person
 scope='foundation:'+user.id+':'+(code||'staff')
 pending=LS.get('queue',{})
 const grp=code||rooms.find(r=>r.code===LS.get('grp',''))?.code||rooms[0]?.code||''
 const p=pending[grp]?.p||work?.p
 for(const k of ['dn','i','hi','seen','tot'])if(p?.[k]!=null)LS.set(k,p[k])
 const cfg=rooms.find(r=>r.code===grp)?.cfg
 if(!code&&Number.isInteger(cfg?.i))LS.set('i',pending[grp]?.i??cfg.i)
 Object.entries({reg:true,role:code?'student':'coach',cn:code?'':name,nm:code?name:'',grp,ph:phone||LS.get('ph',''),cgs:rooms.map(r=>({n:r.title,c:r.code}))}).forEach(([k,v])=>LS.set(k,v))
 drain()
 return user.id
}
export async function logout(){
 await drain()
 if(Object.keys(pending).length&&!confirm('ستبقى تغييرات غير مرسلة على هذا الجهاز حتى الدخول مجدداً. متابعة؟'))return
 await db.auth.signOut({scope:'local'})
 location.reload()
}
export const RT={
 mode:'supabase',now:()=>Date.now(),
 cfg:save,
 beat(g,n,off){save(g,{off:!!off})},
 put(g,n,lv,p){save(g,{off:false,...(lv?{lv}:{}),...(p?{p}:{})})},
 watch(g,cb){
 let stopped=false,running=false,again=false
 async function pull(){
 if(running){again=true;return}
 running=true
 try{
 const room=await read(db.from('bca_rooms').select().eq('code',g).single())
 const rows=await read(db.from('bca_work').select('*,bca_people(name)').eq('code',g))
 if(!stopped)cb({cfg:{...room.cfg,...(me.role==='student'?{}:pending[g])},stu:Object.fromEntries(rows.map(w=>[w.id,{...w,n:w.bca_people?.name||w.id}]))})
 }catch{if(!stopped)notice('تعذّر تحديث الحصة')}
 finally{running=false;if(again&&!stopped){again=false;pull()}}
 }
 refresh=pull
 const channel=db.channel('bca-'+g)
 for(const table of ['bca_rooms','bca_work'])channel.on('postgres_changes',{event:'*',schema:'public',table,filter:'code=eq.'+g},pull)
 channel.subscribe(s=>{if(s==='SUBSCRIBED')pull()})
 pull()
 const timer=setInterval(pull,20000)
 return ()=>{stopped=true;refresh=()=>{};clearInterval(timer);db.removeChannel(channel)}
 }
}
