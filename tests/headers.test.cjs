const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const cfg=require('../vercel.json');
test('public and admin browser policies',()=>{
 for(const path of ['/(.*)','/admin','/admin/','/admin/index.html']){
  const headers=cfg.headers.find(x=>x.source===path).headers;
  const get=k=>headers.find(h=>h.key===k)?.value;
  assert.equal(get('X-Content-Type-Options'),'nosniff');
  const policy=get('Content-Security-Policy').split(';').map(s=>s.trim());
  assert.ok(policy.includes("script-src 'self'"));
  assert.ok(policy.includes(path==='/(.*)'?"frame-ancestors 'self'":"frame-ancestors 'none'"));
 }
});
test('local script files exist and no inline handlers',()=>{
 for(const page of ['index.html','admin/index.html']){
  const html=fs.readFileSync(page,'utf8');
  assert.doesNotMatch(html,/<[^>]+\son\w+\s*=/i);
  for(const [,src] of html.matchAll(/<script[^>]+src="(\/[^"]+)"/gi))assert.ok(fs.existsSync('.'+src.split('?')[0]),src);
 }
});
