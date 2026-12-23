'use strict';
const core=require('../clinic-core.js');
const store=require('../clinic-store.js');
module.exports=async(req,res)=>{
  res.setHeader("Cache-Control","no-store, private");
  res.setHeader("X-Content-Type-Options","nosniff");
  res.setHeader("X-Robots-Tag","noindex, nofollow");
  const environment=process.env.VERCEL_ENV==="production"?"production":"preview";
  const audit=(event,status)=>console.info(JSON.stringify({event:"cms."+event,status,at:new Date().toISOString()}));
  const json=(status,value)=>res.status(status).json({...value,environment});
  if(!["GET","POST"].includes(req.method)){res.setHeader("Allow","GET, POST");return json(405,{error:"Method not allowed"});}
  if(!store.configured())return json(503,{configured:false,error:"관리자 활성화 설정이 필요합니다. 환자용 홈페이지는 기본 안내를 유지합니다."});
  try{
    if(req.method==="GET"){
      if(!await store.authorized(req))return json(200,{configured:true,authenticated:false});
      return json(200,{configured:true,authenticated:true,state:await store.readState()});
    }
    if(!store.sameOrigin(req))return json(403,{error:"허용되지 않은 요청입니다."});
    if(String(req.headers["content-type"]||"").split(";")[0].trim().toLowerCase()!=="application/json")return json(415,{error:"JSON만 허용됩니다."});
    const body=typeof req.body==="string"?JSON.parse(req.body):req.body;
    if(!body||typeof body!=="object"||Array.isArray(body)||Buffer.byteLength(JSON.stringify(body),"utf8")>900000)return json(400,{error:"잘못된 요청 또는 용량 초과"});
    if(body.action==="login"){
      const result=await store.login(req,body.password);
      audit("login",result.status||200);
      if(!result.token)return json(result.status,{error:result.error});
      res.setHeader("Set-Cookie",store.cookie(result.token,7200));
      return json(200,{ok:true,state:await store.readState()});
    }
    if(!await store.authorized(req))return json(401,{error:"로그인이 필요합니다."});
    if(body.action==="logout"){
      await store.logout(req);audit("logout",200);res.setHeader("Set-Cookie",store.cookie("",0));return json(200,{ok:true});
    }
    if(!["save","publish"].includes(body.action))return json(400,{error:"지원되지 않는 작업입니다."});
    if(!Number.isSafeInteger(body.version)||body.version<0)return json(400,{error:"버전 오류"});
    const validated=core.validate(body.data);
    if(validated.issues.length)return json(400,{error:validated.issues.join(" / ")});
    const state=await store.readState();
    if(state.version!==body.version)return json(409,{error:"다른 곳에서 수정되었습니다. 새로고침 후 다시 편집하세요."});
    const publish=body.action==="publish";
    if(publish){
      state.history.unshift({when:core.nowKST().replace("T"," "),description:"원장 승인",before:state.published});
      state.history=state.history.slice(0,3);
      state.published=validated.data;
    }
    state.draft=validated.data;state.version++;
    if(Buffer.byteLength(JSON.stringify(state),"utf8")>3500000)return json(400,{error:"저장 데이터 한도 초과. 이미지 크기를 줄여주세요."});
    if(!await store.writeState(body.version,state,publish))return json(409,{error:"동시에 수정되었습니다. 새로고침 후 다시 편집하세요."});
    audit(body.action,200);
    return json(200,{ok:true,state});
  }catch(e){return json(503,{error:"저장 서비스에 연결할 수 없습니다. 잠시 후 다시 시도하세요."});}
};
