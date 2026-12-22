/* Render approved clinic content using DOM text nodes (never administrator HTML). */
(function(){
'use strict';
const C=window.ClinicCore;
const qs=(x)=>document.querySelector(x);
const grid=qs(".notice-grid"), table=qs(".time-table");
if(!C||!grid||!table)return;
const templates=[...grid.querySelectorAll("details")].map(t=>t.cloneNode(true));
const staticHours=table.innerHTML;
let lastNoticeKey="", lastHourKey="", failed=false;
function el(tag,cls,text){const x=document.createElement(tag);if(cls)x.className=cls;if(text!==undefined)x.textContent=text;return x;}
function enlarge(src,title){
  const dialog=el("dialog","clinic-poster-dialog");dialog.setAttribute("aria-label",title+" 포스터");
  const close=el("button","clinic-dialog-close","닫기");close.type="button";close.onclick=()=>dialog.close();
  const img=el("img");img.src=src;img.alt=title+" 포스터";
  dialog.append(close,img);document.body.append(dialog);dialog.addEventListener("close",()=>dialog.remove(),{once:true});dialog.showModal();close.focus();
}
function buildCard(n,opened){
  const t=templates[n.id==="rehab"?1:0].cloneNode(true);
  t.id="notice-"+n.id;t.dataset.noticeId=n.id;t.open=opened.has(n.id);
  t.querySelector(".notice-label").textContent=n.label||"병원 공지";
  t.querySelector(".notice-title").textContent=n.title;
  t.querySelector(".notice-desc").textContent=n.summary;
  t.querySelector(".notice-panel p").textContent=n.body;
  if(n.id!=="traffic"&&n.id!=="rehab")t.querySelector(".notice-icon svg").innerHTML='<rect x="5" y="4" width="14" height="16" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>';
  const cta=t.querySelector(".notice-action");
  if(n.cta==="none")cta.remove();else{cta.href=n.cta==="hours"?"#info-location":"#treat";cta.textContent=n.cta==="hours"?"진료시간·위치 안내":"치료 프로그램 보기";}
  const poster=t.querySelector(".notice-poster-link");
  if(!n.poster||!C.posterOK(n.poster)){poster.remove();t.querySelector(".notice-panel-content").style.gridTemplateColumns="1fr";}
  else{
    const src=C.posters[n.poster]||n.poster;
    const img=poster.querySelector("img");img.src=src;img.alt=n.title+" 공지 포스터";
    const button=el("button","notice-poster-link");button.type="button";button.append(img,el("span","","포스터 크게 보기"));button.onclick=()=>enlarge(src,n.title);poster.replaceWith(button);
  }
  return t;
}
function render(data,time){
  const visible=data.notices.filter(x=>C.statusOf(x,time)==="게시중");
  const nk=JSON.stringify(visible);
  if(nk!==lastNoticeKey||failed){const opened=new Set([...grid.querySelectorAll("details[open]")].map(x=>x.dataset.noticeId||x.id.replace(/^notice-/,"")));grid.replaceChildren(...visible.map(n=>buildCard(n,opened)));qs("#notices").hidden=!visible.length;lastNoticeKey=nk;}
  const date=time.slice(0,10), day=C.activeHours(data,time);
  const st=day?C.status(day,time):"문의";
  const upcoming=data.exceptions.filter(e=>e.date>=date).sort((a,b)=>a.date.localeCompare(b.date));
  const hk=JSON.stringify([data.hours,upcoming,date,st]);
  if(hk!==lastHourKey||failed){
    table.replaceChildren();
    const now=el("div","clinic-today");
    const head=el("div","clinic-today-head");
    const status=el("span","clinic-today-status"+(st==="진료 중"?" clinic-open":""),st==="휴게시간"?"점심시간":st);
    head.append(el("span","","오늘의 진료"),status);
    const dateLabel=iso=>{const [y,m,d]=iso.split("-");return Number(m)+"월 "+Number(d)+"일 "+C.days[C.dayIndex(iso)];};
    const range=(a,b)=>a+" – "+b;
    const hourLabel=h=>h.closed?"휴진":range(h.start,h.end);
    now.append(head,el("p","clinic-today-date",dateLabel(date)));
    if(day){
      if(day.title)now.append(el("p","clinic-today-detail",day.title));
      now.append(el("span","clinic-today-time",hourLabel(day)));
      if(!day.closed&&day.pt)now.append(el("p","clinic-today-detail","물리치료 "+range(day.ptStart,day.ptEnd)));
      if(!day.closed&&day.lunch)now.append(el("p","clinic-today-detail","점심시간 "+range(day.lunchStart,day.lunchEnd)));
    }
    table.append(now);
    const sig=h=>h.closed?"closed":JSON.stringify([h.start,h.end,h.pt,h.pt?h.ptStart:"",h.pt?h.ptEnd:"",h.lunch,h.lunch?h.lunchStart:"",h.lunch?h.lunchEnd:""]);
    function row(label,value,cls){let r=el("div","time-row"+(cls?" "+cls:""));r.append(el("span","",label),el("span","",value));table.append(r);}
    for(let i=0;i<data.hours.length;i++){const h=data.hours[i],first=i;while(i+1<data.hours.length&&sig(h)===sig(data.hours[i+1]))i++;
      const label=i===first?C.days[i]:first===0&&i===4?"평일":C.days[first][0]+"~"+C.days[i][0]+"요일";
      row(label,hourLabel(h),"clinic-group"+(h.closed?" off":""));
      if(!h.closed&&h.pt)row("물리치료",range(h.ptStart,h.ptEnd),"clinic-hours-sub");
      if(!h.closed&&h.lunch)row("점심시간",range(h.lunchStart,h.lunchEnd),"clinic-hours-sub");
    }
    row("공휴일","휴진","clinic-group off");
    if(upcoming.length){table.append(el("h4","clinic-special-title","특별 진료 일정"));for(const e of upcoming){table.append(el("p","clinic-special",dateLabel(e.date)+" · "+e.title+" · "+hourLabel(e)));if(!e.closed&&e.lunch)table.append(el("p","clinic-special","점심시간 "+range(e.lunchStart,e.lunchEnd)));if(!e.closed&&e.pt)table.append(el("p","clinic-special","물리치료 "+range(e.ptStart,e.ptEnd)));}}
    lastHourKey=hk;
  }
  failed=false;return {count:visible.length,status:st};
}
function failure(){if(failed)return;failed=true;qs("#notices").hidden=false;grid.replaceChildren(el("p","clinic-fallback","공지사항을 확인할 수 없습니다. 병원에 문의해 주세요."));table.innerHTML=staticHours;table.prepend(el("p","clinic-fallback","진료시간 정보를 갱신하지 못했습니다. 아래 기본 시간은 변경되었을 수 있으니 내원 전 전화로 확인해 주세요."));}
window.ClinicRender={render};
const preview=window.parent!==window&&new URLSearchParams(location.search).get("sdPreview")==="1";
if(preview){
  document.addEventListener("click",e=>{const a=e.target.closest("a");if(a&&!String(a.getAttribute("href")||"").startsWith("#")){e.preventDefault();e.stopImmediatePropagation();}},true);
  return;
}
let running=false;
async function refresh(){
  if(running||document.hidden)return;
  running=true;
  try{
    const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),8000);let r;try{r=await fetch("/api/clinic-content",{cache:"no-store",signal:controller.signal});}finally{clearTimeout(timer)}if(!r.ok)throw Error("response");
    const p=await r.json(),valid=C.validate(p.data);if(valid.issues.length||typeof p.time!=="string")throw Error("invalid");
    render(valid.data,p.time);
  }catch{failure();}finally{running=false;}
}
refresh();setInterval(refresh,60000);document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh()});
})();
