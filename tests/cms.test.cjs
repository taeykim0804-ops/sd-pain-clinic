'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const C=require('../clinic-core');
const Store=require('../clinic-store');
const admin=require('../api/clinic-admin');
const publicApi=require('../api/clinic-content');

const memory=new Map();
function installMock(){
 process.env.UPSTASH_REDIS_REST_URL="https://example.invalid";
 process.env.UPSTASH_REDIS_REST_TOKEN="synthetic-test-token";
 process.env.SD_ADMIN_PASSWORD="synthetic-test-password-not-real";
 process.env.VERCEL_ENV="preview";
 process.env.VERCEL_URL="test-only.example.invalid";
 global.fetch=async(url,opts)=>{
   assert.equal(url,"https://example.invalid");
   const [cmd,...args]=JSON.parse(opts.body);
   let result;
   if(cmd==="GET")result=memory.get(args[0])??null;
   else if(cmd==="SET"){memory.set(args[0],args[1]);result="OK"}
   else if(cmd==="DEL")result=memory.delete(args[0])?1:0;
   else if(cmd==="EXISTS")result=memory.has(args[0])?1:0;
   else if(cmd==="EVAL"){
     const [script,n,...rest]=args,keys=rest.slice(0,n),argv=rest.slice(n);
     if(script.includes("INCR")){result=Number(memory.get(keys[0])||0)+1;memory.set(keys[0],String(result));}
     else {
       if((memory.get(keys[0])||"0")!==argv[0])result=0;
       else {memory.set(keys[0],argv[2]);memory.set(keys[1],argv[1]);if(argv[3]==="1")memory.set(keys[2],argv[4]);result=1;}
     }
   } else throw Error("unexpected cmd "+cmd);
   return {ok:true,json:async()=>({result})};
 }
}
const host="test-only.example.invalid";
async function run(fn,method="GET",body,headers={}){
 const req={method,body,headers:{host,origin:"https://"+host,"content-type":"application/json",...headers}};
 const res={code:200,headers:{},body:null,setHeader(name,value){this.headers[name]=value},status(n){this.code=n;return this},json(data){this.body=data;return this}};
 await fn(req,res);return res;
}
test("initial model and strict KST schedules",()=>{
 assert.deepEqual(C.validate(C.initial).issues,[]);
 assert.equal(C.nowKST(new Date("2026-12-24T15:00:00Z")),"2026-12-25T00:00");
 assert.equal(C.dayIndex("2026-11-28"),5);
 assert.equal(C.status(C.initial.hours[0],"2026-11-30T13:00"),"휴게시간");
 assert.equal(C.status(C.initial.hours[0],"2026-11-30T19:15"),"진료 외 시간 · 물리치료 운영");
 const n={enabled:true,start:"2026-12-24T09:00",end:"2026-12-26T00:00"};
 assert.equal(C.statusOf(n,"2026-12-24T08:59"),"예약");
 assert.equal(C.statusOf(n,"2026-12-24T09:00"),"게시중");
 assert.equal(C.statusOf(n,"2026-12-26T00:00"),"종료");
 const invalid=C.clone(C.initial);invalid.hours[0].end="08:00";assert.ok(C.validate(invalid).issues.length);
 invalid.hours[0].end="19:00";invalid.notices[0].poster="data:image/svg+xml,<svg onload=alert(1)>";assert.ok(C.validate(invalid).issues.length);
 invalid.notices[0].poster="original-traffic";invalid.notices[0].start="2026-02-30T09:00";assert.ok(C.validate(invalid).issues.length);
});
test("unconfigured admin is locked; patient default remains available",async()=>{
 delete process.env.UPSTASH_REDIS_REST_URL;delete process.env.UPSTASH_REDIS_REST_TOKEN;delete process.env.KV_REST_API_URL;delete process.env.KV_REST_API_TOKEN;delete process.env.SD_ADMIN_PASSWORD;
 assert.equal((await run(admin)).code,503);
 const p=await run(publicApi);assert.equal(p.code,200);assert.equal(p.body.source,"default");assert.equal(p.body.data.notices.length,2);
});
test("auth, CSRF, draft/publish separation, CAS, exceptions, restore, logout",async()=>{
 installMock();
 const a=await run(admin);assert.equal(a.code,200);assert.equal(a.body.authenticated,false);assert.equal(a.body.state,undefined);
 assert.equal((await run(admin,"POST",{action:"save",version:0,data:C.initial})).code,401);
 assert.equal((await run(admin,"POST",{action:"login",password:process.env.SD_ADMIN_PASSWORD},{origin:"https://attacker.invalid"})).code,403);
 assert.equal((await run(admin,"POST",{action:"login",password:"wrong"})).code,401);
 const login=await run(admin,"POST",{action:"login",password:process.env.SD_ADMIN_PASSWORD});assert.equal(login.code,200);
 assert.match(login.headers["Set-Cookie"],/HttpOnly; Secure; SameSite=Strict/);
 const cookie=login.headers["Set-Cookie"].split(";")[0];
 const headers={cookie};
 let state=login.body.state;
 const draft=C.clone(state.draft);
 draft.notices[0].title="수정 테스트";
 draft.hours[0].end="18:00";
 draft.exceptions.push({...draft.hours[0],id:"holiday",date:"2026-12-25",title:"휴진 테스트",closed:true});
 assert.equal(C.status(C.activeHours(draft,"2026-12-25T12:00"),"2026-12-25T12:00"),"휴진");
 const save=await run(admin,"POST",{action:"save",version:0,data:draft},headers);assert.equal(save.code,200);assert.equal(save.body.state.version,1);
 assert.notEqual((await run(publicApi)).body.data.notices[0].title,"수정 테스트");
 assert.equal((await run(admin,"POST",{action:"publish",version:0,data:draft},headers)).code,409);
 const pub=await run(admin,"POST",{action:"publish",version:1,data:draft},headers);assert.equal(pub.code,200);assert.equal(pub.body.state.history.length,1);
 const publicData=(await run(publicApi)).body.data;
 assert.equal(publicData.notices[0].title,"수정 테스트");assert.equal(publicData.hours[0].end,"18:00");assert.equal(publicData.notices[0].posterName,"");
 const restore=await run(admin,"POST",{action:"save",version:2,data:pub.body.state.history[0].before},headers);assert.equal(restore.code,200);
 assert.equal((await run(publicApi)).body.data.notices[0].title,"수정 테스트");
 const rollback=await run(admin,"POST",{action:"publish",version:3,data:restore.body.state.draft},headers);assert.equal(rollback.code,200);assert.equal((await run(publicApi)).body.data.notices[0].title,C.initial.notices[0].title);
 assert.equal((await run(admin,"POST",{action:"logout"},headers)).code,200);
 assert.equal((await run(admin,"POST",{action:"publish",version:4,data:draft},headers)).code,401);
 assert.equal((await run(admin,"GET",undefined,headers)).body.authenticated,false);
});
test("production and preview storage keys are isolated",()=>{
 process.env.VERCEL_ENV="preview";const p=Store.key("state");
 process.env.VERCEL_ENV="production";assert.notEqual(Store.key("state"),p);process.env.VERCEL_ENV="preview";
});
test("rate limit and unsafe requests",async()=>{
 installMock();let x;
 for(let i=0;i<6;i++)x=await run(admin,"POST",{action:"login",password:"wrong"},{ "x-vercel-forwarded-for":"192.0.2.1"});
 assert.equal(x.code,429);
 assert.equal((await run(admin,"POST",{action:"login",password:"wrong"},{"content-type":"text/plain"})).code,415);
 assert.equal((await run(publicApi,"POST",{})).code,405);
});

test("security boundaries and session revocation",async()=>{
 memory.clear();installMock();
 assert.equal((await run(admin,"POST",{action:"save"},{"sec-fetch-site":"cross-site"})).code,403);
 assert.equal((await run(admin,"POST",{action:"save"},{"content-type":"application/jsonp"})).code,415);
 const login=await run(admin,"POST",{action:"login",password:process.env.SD_ADMIN_PASSWORD});
 const cookie=login.headers["Set-Cookie"].split(";")[0];
 process.env.SD_ADMIN_PASSWORD="another-synthetic-password";
 assert.equal((await run(admin,"GET",undefined,{cookie})).body.authenticated,false);
 process.env.VERCEL_ENV="production";
 assert.equal(Store.sameOrigin({headers:{host,origin:"https://"+host}}),false);
 assert.equal(Store.sameOrigin({headers:{host:"www.sdrehabpain.com",origin:"https://www.sdrehabpain.com"}}),true);
});
