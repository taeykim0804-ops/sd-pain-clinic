'use strict';
const core=require('./clinic-core.js');
const crypto=require('node:crypto');
const configured=()=>Boolean(redisConfig()&&typeof process.env.SD_ADMIN_PASSWORD==="string"&&process.env.SD_ADMIN_PASSWORD.length>=16);
function redisConfig(){
  const url=process.env.UPSTASH_REDIS_REST_URL||process.env.KV_REST_API_URL;
  const token=process.env.UPSTASH_REDIS_REST_TOKEN||process.env.KV_REST_API_TOKEN;
  try{const u=new URL(url);if(u.protocol!=="https:"||u.username||u.password)return null;}catch{return null;}
  return token?{url,token}:null;
}
function key(name){
  // Preview environments are deliberately isolated from production.
  const env=process.env.VERCEL_ENV==="production"?"production":process.env.VERCEL_URL?"preview-"+crypto.createHash("sha256").update(process.env.VERCEL_URL).digest("hex").slice(0,16):"development";
  return "sd-clinic:v1:"+env+":"+name;
}
async function redis(...args){
  const c=redisConfig();if(!c)throw Error("storage not configured");
  const r=await fetch(c.url,{method:"POST",headers:{Authorization:"Bearer "+c.token,"Content-Type":"application/json"},body:JSON.stringify(args),signal:AbortSignal.timeout(6000),cache:"no-store"});
  if(!r.ok)throw Error("storage HTTP error");
  const data=await r.json();if(data.error||!Object.hasOwn(data,"result"))throw Error("storage command error");
  return data.result;
}
function defaultState(){return {version:0,published:core.clone(core.initial),draft:core.clone(core.initial),history:[]};}
async function readState(){
  const raw=await redis("GET",key("state"));return raw?JSON.parse(raw):defaultState();
}
async function readPublic(){
  const raw=await redis("GET",key("published"));return raw?JSON.parse(raw):core.clone(core.initial);
}
const CAS="local v=redis.call('GET',KEYS[1]) or '0'; if v~=ARGV[1] then return 0 end; if ARGV[4]=='1' then local old=redis.call('GET',KEYS[3]); if old then redis.call('SET',KEYS[4],old,'EX',2592000,'NX') end; end; redis.call('SET',KEYS[2],ARGV[2]); redis.call('SET',KEYS[1],ARGV[3]); if ARGV[4]=='1' then redis.call('SET',KEYS[3],ARGV[5]) end; return 1";
async function writeState(expected,state,publish){
  return Number(await redis("EVAL",CAS,4,key("version"),key("state"),key("published"),key("backup:"+core.nowKST().slice(0,10)),String(expected),JSON.stringify(state),String(state.version),publish?"1":"0",publish?JSON.stringify(state.published):""))===1;
}
const digest=x=>crypto.createHash("sha256").update(x).digest("hex");
const sessionKey=t=>key("session:"+crypto.createHmac("sha256",process.env.SD_ADMIN_PASSWORD).update(t).digest("hex"));
const cookieName="__Host-sdclinic";
function readCookie(req){return (String(req.headers.cookie||"").split(";").map(s=>s.trim()).find(s=>s.startsWith(cookieName+"="))||"").slice(cookieName.length+1);}
function cookie(token,age){return cookieName+"="+token+"; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age="+age;}
async function authorized(req){
  const t=readCookie(req);
  return /^[a-f0-9]{64}$/.test(t)&&Number(await redis("EXISTS",sessionKey(t)))===1;
}
const LIMIT="local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end; return n";
async function login(req,password){
  const ip=String(req.headers["x-vercel-forwarded-for"]||req.headers["x-forwarded-for"]||"unknown").split(",")[0].trim().slice(0,100);
  const k=key("login:"+digest(ip));
  const globalAttempts=Number(await redis("EVAL",LIMIT,1,key("login-global"),300));
  if(globalAttempts>60)return {status:429,error:"로그인 시도가 많습니다. 5분 후 다시 시도하세요."};
  const attempts=Number(await redis("EVAL",LIMIT,1,k,300));
  if(attempts>5)return {status:429,error:"로그인 시도가 많습니다. 5분 후 다시 시도하세요."};
  if(typeof password!=="string"||password.length>512||!crypto.timingSafeEqual(Buffer.from(digest(password)),Buffer.from(digest(process.env.SD_ADMIN_PASSWORD))))return {status:401,error:"비밀번호가 올바르지 않습니다."};
  const token=crypto.randomBytes(32).toString("hex");
  await redis("SET",sessionKey(token),"1","EX",7200);
  await redis("DEL",k);
  return {token};
}
async function logout(req){const t=readCookie(req);if(/^[a-f0-9]{64}$/.test(t))await redis("DEL",sessionKey(t));}
function sameOrigin(req){
  if(req.headers["sec-fetch-site"] && req.headers["sec-fetch-site"]!=="same-origin")return false;
  if(process.env.VERCEL_ENV==="production"&&!["www.sdrehabpain.com","sdrehabpain.com"].includes(String(req.headers.host).toLowerCase()))return false;
  try{const origin=new URL(req.headers.origin||"");return origin.protocol==="https:"&&origin.host===String(req.headers.host||"").toLowerCase()&&origin.pathname==="/"&&!origin.username&&!origin.password;}catch{return false;}
}
module.exports={configured,redisConfig,key,redis,defaultState,readState,readPublic,writeState,authorized,login,logout,cookie,sameOrigin};
