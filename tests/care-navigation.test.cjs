const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const slugs=['shoulder','lumbar','emg','knee','foot-ankle','postop'];
test('care return destination exists on homepage',()=>{
  const html=fs.readFileSync('index.html','utf8');
  assert.match(html,/id="sd-v3-conditions"/);
});
for(const slug of slugs)test('care mobile navigation: '+slug,()=>{
 const html=fs.readFileSync('care/'+slug+'/index.html','utf8');
 const crumb=html.match(/<div class="wrap crumb"[^>]*>[^]*?<\/div>/)[0];
 assert.doesNotMatch(crumb,/<a\b/i);
 assert.match(crumb,/aria-current="page"/);
 const nav=html.match(/<nav class="mobilebar care-nav"[^>]*>[^]*?<\/nav>/)[0];
 assert.match(nav,/class="nav-action back-action" href="\/#sd-v3-conditions"/);
 assert.match(nav,/class="nav-action home-action" href="\/"[\s>]/);
 assert.equal((nav.match(/<svg\b/g)||[]).length,2);
 assert.doesNotMatch(nav,/target=|\son\w+\s*=/i);
 assert.match(html,/href="tel:0269538709"/);
 assert.match(html,/href="\/#info-location"/);
 assert.match(html,/rel="canonical"/);
 assert.match(html,/application\/ld\+json/);
 assert.match(html,/\.mobilebar\{display:none\}/);
 assert.match(html,/safe-area-inset-bottom/);
});
