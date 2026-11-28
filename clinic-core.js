/* SD-003 shared content model; no credentials or patient records. */
(function (root, factory) {
  const core = factory();
  if (typeof module === 'object' && module.exports) module.exports = core;
  else root.ClinicCore = core;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const days = ["월요일","화요일","수요일","목요일","금요일","토요일","일요일"];
  const posters = { "original-traffic": "/배너.jpg", "original-rehab": "/배너사진2.png" };
  const initial = { notices: [
    {id:"traffic",label:"진료 안내",title:"교통사고 진료 안내",summary:"자동차보험 진료 및 내원 절차",body:"교통사고 후 통증이나 불편감으로 방문하시는 경우, 진료 가능 여부와 자동차보험 적용 절차를 내원 전에 접수처로 문의해 주세요.",cta:"hours",enabled:true,start:"",end:"",poster:"original-traffic",posterName:"배너.jpg"},
    {id:"rehab",label:"재활 프로그램",title:"무릎·어깨 수술 후 재활",summary:"수술 후 진료 및 단계별 재활 안내",body:"수술의 종류와 현재 기능, 수술 의료진의 지침을 확인한 뒤 회복 단계에 맞는 재활치료 계획을 상담합니다. 내원 시 수술 관련 자료가 있다면 지참해 주세요.",cta:"treat",enabled:true,start:"",end:"",poster:"original-rehab",posterName:"배너사진2.png"}
  ], hours: days.map((name,i)=>({name,closed:i===6,start:"09:00",end:i<5?"19:00":"14:00",pt:i<5,ptStart:"09:00",ptEnd:i<5?"19:30":"14:00",lunch:i<5,lunchStart:"13:00",lunchEnd:"14:00"})), exceptions:[] };
  const clone = x => JSON.parse(JSON.stringify(x));
  const nowKST = (date=new Date()) => new Date(date.getTime()+32400000).toISOString().slice(0,16);
  const dayIndex = date => (new Date(date+"T12:00:00+09:00").getUTCDay()+6)%7;
  const statusOf = (n,time) => !n.enabled ? "숨김" : n.start && time<n.start ? "예약" : n.end && time>=n.end ? "종료" : "게시중";
  const hourText = h => h.closed ? "휴진" : h.start+" - "+h.end;
  const activeHours = (data,time) => data.exceptions.find(x=>x.date===time.slice(0,10)) || data.hours[dayIndex(time.slice(0,10))];
  const status = (h,time) => {
    if(h.closed)return "휴진";
    const t=time.slice(11,16);
    if(h.lunch&&t>=h.lunchStart&&t<h.lunchEnd)return "휴게시간";
    if(t<h.start||t>=h.end) {
      if(h.pt&&t>=h.ptStart&&t<h.ptEnd)return "진료 외 시간 · 물리치료 운영";
      return t<h.start?"진료 시작 전":"진료 종료";
    }
    return "진료 중";
  };
  function dateOK(s) {
    if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
    const x=new Date(s+"T00:00:00Z");
    return Number.isFinite(x.valueOf())&&x.toISOString().slice(0,10)===s;
  }
  const timeOK=s=>typeof s==="string"&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s);
  const datetimeOK=s=>s===""||(typeof s==="string"&&s.length===16&&s[10]==="T"&&dateOK(s.slice(0,10))&&timeOK(s.slice(11)));
  const idOK=s=>typeof s==="string"&&/^[a-zA-Z0-9_-]{1,64}$/.test(s);
  const textOK=(s,max)=>typeof s==="string"&&s.length<=max;
  const isObject=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
  const posterOK=s=>s===""||Object.prototype.hasOwnProperty.call(posters,s)||typeof s==="string"&&s.length<=240000&&/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(s);
  function validate(input) {
    const issues=[],fail=s=>issues.push(s);
    if(!isObject(input)||!Array.isArray(input.notices)||!Array.isArray(input.hours)||!Array.isArray(input.exceptions))return {issues:["데이터 형식 오류"]};
    if(input.notices.length>12||input.hours.length!==7||input.exceptions.length>60)return {issues:["공지 최대 12건, 예외 최대 60건, 요일 7개"]};
    const ids=new Set(),dates=new Set();
    const notices=input.notices.map((n,i)=>{
      if(!isObject(n)){fail("공지 "+(i+1)+" 형식 오류");return null;}
      const {id,label,title,summary,body,cta,enabled,start,end,poster,posterName}=n;
      if(!idOK(id)||ids.has(id))fail("공지 식별자 오류");
      ids.add(id);
      if(!textOK(label,24)||!textOK(title,65)||!title.trim()||!textOK(summary,110)||!textOK(body,1000)||(!summary.trim()&&!body.trim()))fail("공지 "+(i+1)+": 제목·내용을 확인하세요.");
      if(!["hours","treat","none"].includes(cta)||typeof enabled!=="boolean")fail("공지 표시 설정 오류");
      if(!datetimeOK(start)||!datetimeOK(end)||(start&&end&&start>=end))fail("공지 "+(i+1)+": 게시 시작·종료 오류");
      if(!posterOK(poster)||!textOK(posterName,160))fail("포스터 형식 또는 용량 오류");
      return {id,label,title,summary,body,cta,enabled,start,end,poster,posterName};
    });
    function normalizeHour(h,label) {
      if(!isObject(h)){fail(label+" 형식 오류");return {};}
      const {closed,start,end,pt,ptStart,ptEnd,lunch,lunchStart,lunchEnd}=h;
      if([closed,pt,lunch].some(x=>typeof x!=="boolean"))fail(label+": 체크 설정 오류");
      if([start,end,ptStart,ptEnd,lunchStart,lunchEnd].some(x=>!timeOK(x)))fail(label+": 시간 형식 오류");
      if(!closed&&(start>=end||(pt&&ptStart>=ptEnd)||(lunch&&(lunchStart>=lunchEnd||lunchStart<start||lunchEnd>end))))fail(label+": 시작·종료 또는 휴게시간 오류");
      return {closed,start,end,pt,ptStart,ptEnd,lunch,lunchStart,lunchEnd};
    }
    const hours=input.hours.map((h,i)=>({name:days[i],...normalizeHour(h,days[i])}));
    const exceptions=input.exceptions.map((h,i)=>{
      if(!isObject(h)){fail("예외 일정 형식 오류");return {};}
      if(!idOK(h.id)||ids.has(h.id)||!dateOK(h.date)||dates.has(h.date)||!textOK(h.title,70)||!h.title.trim())fail("예외 일정 "+(i+1)+": 날짜 중복 또는 제목 오류");
      ids.add(h.id);dates.add(h.date);
      return {id:h.id,date:h.date,title:h.title,...normalizeHour(h,h.date||"예외 일정")};
    });
    const data={notices,hours,exceptions};
    if(JSON.stringify(data).length>600000)fail("전체 공지 데이터가 너무 큽니다. 포스터 수 또는 크기를 줄이세요.");
    return {issues,data};
  }
  function publicData(data,time) {
    const c=clone(data);
    c.notices=c.notices.filter(n=>statusOf(n,time)==="게시중").map(n=>({...n,posterName:""}));
    c.exceptions=c.exceptions.filter(e=>e.date>=time.slice(0,10)).sort((a,b)=>a.date.localeCompare(b.date));
    return c;
  }
  return {days,posters,initial,clone,nowKST,dayIndex,statusOf,hourText,activeHours,status,validate,publicData,posterOK};
});
