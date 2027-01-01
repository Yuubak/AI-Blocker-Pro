const {test}=require('node:test'),assert=require('node:assert/strict'),F=require('../extension/first-party.js');
const base='https://news.example/';
const good={imageOnly:true,external:true,width:1200,height:100,assetPath:'/assets/banner-ad-1200x100.gif'};
test('corroborated responsive first-party promotional banner',()=>{assert.ok(F.bannerEvidence(good));assert.ok(F.bannerEvidence({...good,width:600,height:50,assetPath:'/ads/promo.png'}));});
test('ordinary wide image, GIF, and size alone do not trigger',()=>{for(const assetPath of ['/uploads/news.gif','/banner.jpg','/uploads/1200x100.gif','/gallery/ads-policy-photo.jpg']){const f={...good,assetPath};assert.equal(F.bannerEvidence(f),false,assetPath);}assert.equal(F.bannerEvidence({...good,external:false}),false);});
test('external standard square with explicitly sponsored ad evidence',()=>{assert.ok(F.bannerEvidence({...good,width:300,height:250,assetPath:'/image.png',rel:'nofollow sponsored'}));});
test('protect genuine media, downloads, interactive cards, and small icons',()=>{for(const patch of [{protected:true},{keepMedia:true},{hasDownload:true},{imageOnly:false},{width:48,height:48},{width:1200,height:780}])assert.equal(F.bannerEvidence({...good,...patch}),false);});
test('ordinary external links and same-site store promotions remain',()=>{assert.equal(F.bannerEvidence({...good,external:false,alt:'Buy now'}),false);assert.equal(F.bannerEvidence({...good,assetPath:'/uploads/photo.png',width:800,height:400}),false);assert.equal(F.externalLink('https://shop.news.example/offer',base),false);assert.equal(F.externalLink('https://news.example.evil.example/',base),true);});
function element({matches=()=>false,query=()=>null,queryAll=()=>[],attrs={},text='',cls='',id='',rect={width:900,height:500},click=()=>{}}={}){
 return {isConnected:true,disabled:false,className:cls,id,textContent:text,innerText:text,childElementCount:0,matches,querySelector:query,querySelectorAll:queryAll,getAttribute:k=>attrs[k]??null,closest:()=>null,getClientRects(){return this.isConnected?[{}]:[];},getBoundingClientRect:()=>rect,click};
}
global.getComputedStyle=el=>({display:el.isConnected?'block':'none',visibility:'visible',position:'fixed',opacity:'1'});
test('verified Onlinekhabar wrapper only for exact domain and media, protects articles',()=>{
 const el=element({matches:s=>s===F.SITE_BANNER,query:s=>s==='img,iframe,video,object,embed'?{}:null});
 assert.equal(F.siteBanner(el,'www.onlinekhabar.com'),el);
 assert.equal(F.siteBanner(el,'onlinekhabar.com.evil.example'),null);
 el.querySelector=()=>({});assert.equal(F.siteBanner(el,'www.onlinekhabar.com'),null);
});
test('Onlinekhabar roadblock skips only exact observed label and control, retries, counts disappearance',()=>{
 let clicks=0,t=0,counts=0;
 const btn=element({text:'skip this',click:()=>clicks++});
 const root=element({matches:s=>s===F.SITE_ROAD,query:s=>s==='.ok_rb_advtitle'?{textContent:'Advertisement skip this'}:s==='.ok_roadblok_skip'?btn:s.includes('.roadImg')?{}:null});
 const doc={body:{},readyState:'loading',querySelectorAll:()=>root.isConnected?[root]:[]},c=F.controller(doc,'www.onlinekhabar.com','https://www.onlinekhabar.com/',()=>counts++,()=>t),vp={width:1000,height:800};
 c.tick(true,vp);assert.equal(clicks,0);
 doc.readyState='complete';c.tick(true,vp);assert.equal(clicks,1);c.tick(true,vp);assert.equal(clicks,1);
 t=1001;c.tick(true,vp);assert.equal(clicks,2);root.isConnected=false;c.tick(true,vp);assert.equal(counts,1);
});
test('site control not clicked on a lookalike domain, unrelated label or disabled button',()=>{
 const btn=element({text:'skip this'}),root=element({matches:s=>s===F.SITE_ROAD,query:s=>s==='.ok_rb_advtitle'?{textContent:'Advertisement skip this'}:s==='.ok_roadblok_skip'?btn:s.includes('.roadImg')?{}:null});
 assert.equal(F.siteControl(root,'onlinekhabar.com.fake.example',base),null);assert.equal(F.siteControl(root,'www.onlinekhabar.com',base),btn);
 btn.disabled=true;assert.equal(F.siteControl(root,'www.onlinekhabar.com',base),null);
});
test('generic interstitial requires independent standalone label and large overlay; no login or paywall clicks',()=>{
 const btn=element({text:'Skip ad'}),label=element({text:'Advertisement'});
 const root=element({matches:s=>s===F.ROAD,query:s=>s==='img,iframe'?{}:null,queryAll:s=>s.includes('button')?[btn]:[label],cls:'ad-interstitial'});
 const vp={width:1000,height:800};
 assert.equal(F.genericControl(root,base,vp),btn);
 root.innerText='Sign in to continue';assert.equal(F.genericControl(root,base,vp),null);
 root.innerText='';label.textContent='News';assert.equal(F.genericControl(root,base,vp),null);
 label.textContent='Advertisement';root.getBoundingClientRect=()=>({width:100,height:100});assert.equal(F.genericControl(root,base,vp),null);
});
test('generic skip never follows an advertiser, download, or form action',()=>{
 for(const attrs of [{href:'https://advertiser.example/'},{href:'#section'},{href:'#',target:'_blank'},{href:'#', 'aria-disabled':'true'}]){
  const a=element({text:'Skip this',attrs,matches:s=>s==='a[href]'});assert.equal(F.actionSafe(a,base),false);
 }
 const a=element({text:'Skip ad',attrs:{href:'#'},matches:s=>s==='a[href]'});assert.equal(F.actionSafe(a,base),true);
 const normal=element({text:'Continue'});assert.equal(F.actionSafe(normal,base),false);
});
test('disabled interstitial setting never clicks',()=>{let scanned=0;const c=F.controller({body:{},readyState:'complete',querySelectorAll:()=>{scanned++;return []; }},'example.com',base,()=>{});c.tick(false,{width:1000,height:800});assert.equal(scanned,0);});
