const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const load=name=>JSON.parse(fs.readFileSync(path.join(__dirname,'../extension/rules',name+'.json'),'utf8'));
const tracker=load('tracking'),diagnostics=load('diagnostics');
const matchDomain=(h,d)=>h===d||h.endsWith('.'+d);
// Model only the constrained host/prefix rules emitted by our curated compiler,
// not Chromium's full DNR matching engine.
function blocked(rules,url,type='script'){
 const u=new URL(url);
 return rules.some(r=>{const c=r.condition;if(!c.resourceTypes.includes(type))return false;
 if(c.requestDomains)return c.requestDomains.some(d=>matchDomain(u.hostname,d));
 const [domain,...parts]=c.urlFilter.slice(2).split('/'),p='/'+parts.join('/'),prefix=p.replace(/\^$/,'');
 const actual=u.pathname+u.search;
 return matchDomain(u.hostname,domain)&&actual.startsWith(prefix)&&(!p.endsWith('^')||!actual[prefix.length]||/[^a-zA-Z0-9_%.\-]/.test(actual[prefix.length]));
 });
}
test('analytics targets and documented alternate Yandex endpoints',()=>{for(const u of ['https://www.google-analytics.com/analytics.js','https://www.googletagmanager.com/gtag/js?id=G-123','https://static.hotjar.com/c/hotjar-123.js','https://script.hotjar.com/modules.js','https://mc.yandex.ru/metrika/tag.js','https://mc.yandex.com/metrika/tag.js'])assert.ok(blocked(tracker,u),u);});
test('monitoring targets and package-specific shared CDN rules',()=>{for(const u of ['https://browser.sentry-cdn.com/8.1/bundle.min.js','https://js.sentry-cdn.com/key.min.js','https://d2wy8f7a9ursnm.cloudfront.net/v9/bugsnag.min.js','https://cdn.jsdelivr.net/npm/@bugsnag/js@8/dist/bugsnag.min.js','https://unpkg.com/@sentry/browser@8/bundle.js','https://o123.ingest.sentry.io/api/123/envelope/','https://notify.bugsnag.com/'])assert.ok(blocked(diagnostics,u),u);});
test('shared CDNs, sign-in and unrelated libraries not blocked by new privacy rules',()=>{for(const u of ['https://www.googletagmanager.com/gtm.js?id=GTM-123','https://connect.facebook.net/en_US/sdk.js','https://accounts.google.com/gsi/client','https://cdn.jsdelivr.net/npm/react@19/index.js','https://unpkg.com/vue@3','https://other.cloudfront.net/checkout.js','https://www.yandex.com/search','https://sentry.io/welcome','https://bugsnag.com/docs','https://google-analytics.com.evil.example/','https://www.googletagmanager.com/gtag/json'])assert.equal(blocked([...tracker,...diagnostics],u),false,u);});
test('privacy filters never block top-level navigation or normal media requests',()=>{for(const type of ['main_frame','media','font','stylesheet'])for(const u of ['https://www.google-analytics.com/analytics.js','https://browser.sentry-cdn.com/bundle.js'])assert.equal(blocked([...tracker,...diagnostics],u,type),false);});
