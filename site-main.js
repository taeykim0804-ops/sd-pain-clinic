
/* ===== 상수 (필요 시 여기만 수정) ===== */
const CLINIC_NAME = '서울에스디통증재활의학과의원';
const CLINIC_ADDR = '서울특별시 송파구 가락동 123-7';

/* ===== 약력 더보기 ===== */
function toggleHistory(){
  const c = document.getElementById('docHistory'), b = document.getElementById('btnMoreHistory');
  const collapsed = c.classList.toggle('collapsed');
  b.textContent = collapsed ? '약력 더보기 ▼' : '약력 접기 ▲';
}

/* ===== 아코디언 (Enter/Space 키보드 지원 포함) ===== */
function toggleMainAccordion(h){
  const item = h.parentElement, was = item.classList.contains('active');
  document.querySelectorAll('.cat-item').forEach(el => el.classList.remove('active'));
  if(!was) item.classList.add('active');
}
function toggleSubAccordion(h){
  const item = h.parentElement, was = item.classList.contains('active');
  item.parentElement.querySelectorAll('.sub-item').forEach(el => el.classList.remove('active'));
  if(!was) item.classList.add('active');
}
document.addEventListener('keydown', e => {
  if((e.key === 'Enter' || e.key === ' ') && e.target.matches('.cat-header,.sub-header')){
    e.preventDefault(); e.target.click();
  }
});

/* ===== 지도 길찾기 ===== */
function initMaps(){
  const kakao = document.getElementById('kakaoLink');
  kakao.href = 'https://map.kakao.com/link/search/' + encodeURIComponent(CLINIC_ADDR);

  const tmap = document.getElementById('tmapLink');
  tmap.href = 'tmap://search?name=' + encodeURIComponent(CLINIC_NAME);
  tmap.addEventListener('click', e => {
    const ua = navigator.userAgent;
    const isIOS = /iPhone|iPad|iPod/i.test(ua), isAndroid = /Android/i.test(ua);
    if(!isIOS && !isAndroid){            // PC: 앱 실행 불가 → 안내
      e.preventDefault();
      alert('T맵은 스마트폰에서 이용해 주세요. PC에서는 네이버지도/카카오맵을 이용하실 수 있습니다.');
      return;
    }
    // 앱이 없으면 1.5초 뒤에도 페이지가 그대로 → 스토어로 이동
    const t = setTimeout(() => {
      if(!document.hidden){
        location.href = isIOS ? 'https://apps.apple.com/kr/app/id431589174'
                              : 'https://play.google.com/store/apps/details?id=com.skt.tmap.ku';
      }
    }, 1500);
    document.addEventListener('visibilitychange', () => clearTimeout(t), {once:true});
  });
}

/* ===== 네이버 블로그 (공식 RSS → 자체 서버 /api/naver-blog → JSON) ===== */
async function loadNaverBlog(){
  const box = document.getElementById('naver-blog-list');
  if(!box) return;
  try{
    const r = await fetch('/api/naver-blog');
    if(!r.ok) throw new Error(r.status);
    const data = await r.json();
    const items = (data.items || []).slice(0, 3);
    if(!items.length){ box.innerHTML = '<p class="blog-empty">최신 소식을 준비 중입니다.</p>'; return; }
    box.textContent = '';
    items.forEach(it => {
      const link = String(it.link || '').replace(/^http:\/\//, 'https://');
      if(!/^https:\/\//.test(link)) return;
      const a = document.createElement('a');
      a.className = 'blog-post'; a.href = link; a.target = '_blank'; a.rel = 'noopener';
      const cat = document.createElement('span'); cat.className = 'category'; cat.textContent = 'Latest Column';
      const h3 = document.createElement('h3'); h3.textContent = it.title;
      const p = document.createElement('p'); p.textContent = it.description;
      a.append(cat, h3, p);
      box.appendChild(a);
    });
    if(!box.children.length) throw new Error('no valid links');
  }catch(e){
    console.error('블로그 불러오기 실패:', e);
    box.innerHTML = '<p class="blog-empty">최신 소식을 가져올 수 없습니다. 아래 링크에서 확인해 주세요.</p>';
  }
}
/* ===== 스크롤 등장 ===== */
function initReveal(){
  const els = document.querySelectorAll('.reveal-text');
  if(!('IntersectionObserver' in window)){ els.forEach(el => el.classList.add('is-visible')); return; }
  const io = new IntersectionObserver((entries, o) => {
    entries.forEach(en => { if(en.isIntersecting){ en.target.classList.add('is-visible'); o.unobserve(en.target); } });
  }, {threshold: .1});
  els.forEach(el => io.observe(el));
}

/* ===== 초기화: 한 번만 ===== */
window.addEventListener('DOMContentLoaded', () => {
  initMaps(); if (!(window.parent!==window && new URLSearchParams(location.search).get('sdPreview')==='1')) loadNaverBlog(); initReveal();
});

/* ===== 비급여 탭 ===== */
function switchFeeTab(targetId, btn) {
  document.querySelectorAll('.fee-panel').forEach(panel => {
    panel.classList.remove('active');
  });

  document.querySelectorAll('.fee-tab-btn').forEach(button => {
    button.classList.remove('active');
  });

  const target = document.getElementById(targetId);
  if (target) target.classList.add('active');
  if (btn) btn.classList.add('active');
}
    

document.querySelectorAll('[data-clinic-action]').forEach(button=>{
  button.addEventListener('click',()=>{
    switch(button.dataset.clinicAction){
      case 'toggleHistory': toggleHistory(); break;
      case 'toggleMainAccordion': toggleMainAccordion(button); break;
      case 'toggleSubAccordion': toggleSubAccordion(button); break;
      case 'switchFeeTab': switchFeeTab(button.dataset.fee,button); break;
    }
  });
});

/* UX-003: open the existing fee disclosure when reached by its shortcut. */
(function initVisitFees(){
  const fees = document.getElementById('sd-visit-fees');
  if(!fees) return;
  const shortcut = document.querySelector('.sd-visit-links a[href="#sd-visit-fees"]');
  if(shortcut) shortcut.addEventListener('click', () => { fees.open = true; });
  const reveal = () => { if(location.hash === '#sd-visit-fees') fees.open = true; };
  window.addEventListener('hashchange', reveal);
  reveal();
})();
