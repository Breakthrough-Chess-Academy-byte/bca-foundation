import {chromium} from 'playwright'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'msedge',headless:true})
try{
for(const coach of [false,true]){
 const page=await browser.newPage({viewport:coach?{width:1366,height:900}:{width:390,height:844}})
 page.setDefaultTimeout(5000)
 const errors=[],writes=[]
 page.on('pageerror',e=>{console.error(e.message);errors.push(e)})
 await page.route('**/*',async r=>{
 const u=new URL(r.request().url())
 if(u.hostname==='localhost')return r.fulfill({path:'public/'+(u.pathname==='/'?'index.html':'app.js')})
 if(!u.hostname.endsWith('supabase.co'))return r.abort()
 const body=r.request().postDataJSON()
 if(u.pathname.includes('bca_save'))writes.push(body)
 const json=u.pathname.includes('token')?{user:{id:'1'},access_token:'mock',refresh_token:'mock',expires_in:3600,token_type:'bearer'}:
 u.pathname.includes('people')?{id:'1',name:coach?'ناصر':'طالب',role:coach?'coach':'student'}:
 u.pathname.includes('rooms')?(u.searchParams.has('code')?{cfg:{i:0,hw:[]}}:[{code:'12345',title:'test',cfg:{i:0}}]):
 u.searchParams.get('select')==='p'?{p:null}:[]
 return r.fulfill({json})
 })
 await page.routeWebSocket(/.*/,()=>{})
 await page.goto('http://localhost/?student=someone',{waitUntil:'domcontentloaded'})
 console.log((await page.locator('body').innerText()).slice(-230))
 if(coach){
 await page.locator('[title="دخول المدرب"]').click()
 await page.getByText('كابتن ناصر',{exact:true}).first().click()
 }else{
 await page.getByLabel('اسم المتدرب',{exact:true}).fill('طالب')
 await page.getByLabel('كود الحصة',{exact:true}).fill('12345')
 }
 await page.getByLabel('كلمة السر',{exact:true}).fill('mockpassword')
 await page.locator('.btn.go').click()
 await page.locator('.btn.go').waitFor({state:'detached'})
 await page.waitForTimeout(800)
 assert.equal(errors.length,0)
 assert.ok(writes.length)
 console.log('OK',coach,writes.length)
 await page.close()
}
}finally{await browser.close()}
