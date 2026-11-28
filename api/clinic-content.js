'use strict';
const core=require('../clinic-core.js');
const store=require('../clinic-store.js');
module.exports=async(req,res)=>{
  res.setHeader("X-Content-Type-Options","nosniff");
  if(req.method!=="GET"){res.setHeader("Allow","GET");return res.status(405).json({error:"Method not allowed"});}
  res.setHeader("Cache-Control","no-store");
  const time=core.nowKST();
  try{
    const data=store.redisConfig()?await store.readPublic():core.clone(core.initial);
    const checked=core.validate(data);
    if(checked.issues.length)throw Error("invalid stored content");
    if(store.redisConfig())res.setHeader("Cache-Control","public, max-age=0, s-maxage=30");
    return res.status(200).json({time,data:core.publicData(checked.data,time),source:store.redisConfig()?"approved":"default"});
  }catch{return res.status(503).json({error:"진료정보를 불러오지 못했습니다."});}
};
