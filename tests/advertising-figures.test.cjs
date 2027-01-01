const {test}=require('node:test'),assert=require('node:assert/strict'),F=require('../extension/first-party.js');
const host='ekantipur.com',base='https://ekantipur.com/';
const src='https://assets-cdn.ekantipur.com/uploads/source/ads/promo.jpg';
const editorial='https://assets-cdn.ekantipur.com/uploads/source/news/kantipur/article.jpg';
/* Minimal tree with the CSS selectors used by the pure first-party module. */
class ElementMock {
 constructor(tag,attrs={},children=[],text='',rect={width:990,height:120}){
  this.tagName=tag.toUpperCase();this.attrs=attrs;this.className=attrs.class||'';this.id=attrs.id||'';this.children=children;this.ownText=text;this.rect=rect;
  for(const c of children)c.parentElement=this;
 }
 get textContent(){return this.ownText+this.children.map(c=>c.textContent).join(' ');}
 getAttribute(k){return this.attrs[k]??null;}
 hasAttribute(k){return k in this.attrs;}
 getBoundingClientRect(){return this.rect;}
 matches(selector){
  return selector.split(',').some(s=>{
   s=s.trim();const tag=s.match(/^[a-z][a-z0-9-]*/i);
   if(tag&&tag[0].toUpperCase()!==this.tagName)return false;
   for(const c of s.matchAll(/\.([\w-]+)/g))if(!this.className.split(/\s+/).includes(c[1]))return false;
   for(const a of s.matchAll(/\[([^\]=]+)(?:=([^\]]+))?\]/g)){const prefix=a[1].endsWith('^'),key=prefix?a[1].slice(0,-1):a[1];if(!(key in this.attrs))return false;const val=a[2]?.replace(/["']/g,'');if(val!==undefined&&(prefix?!this.attrs[key].startsWith(val):this.attrs[key]!==val))return false;}
   return !!(tag||s.startsWith('.')||s.startsWith('['));
  });
 }
 closest(selector){for(let e=this;e;e=e.parentElement)if(e.matches(selector))return e;return null;}
 querySelectorAll(selector){return this.children.flatMap(c=>[...(c.matches(selector)?[c]:[]),...c.querySelectorAll(selector)]);}
 querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
}
const el=(...args)=>new ElementMock(...args);
function banner({path=src,figureClass='no-hover',wrapperClass='spo-section banner_spo',href='https://advertiser.example/',linkAttrs={},imageAttrs={},caption=null,extra=[]}={}){
 const img=el('img',{src:path,...imageAttrs});
 const link=el('a',{href,...linkAttrs},[img]);
 const figure=el('figure',{class:figureClass},[link,...(caption?[el('figcaption',{},[],caption)]:[]),...extra]);
 const wrapper=el('div',{class:wrapperClass},[figure]);
 const main=el('main',{},[wrapper,el('article',{},[el('h2',{},[],'Ordinary headline')])]);
 return {img,link,figure,wrapper,main};
}
test('Kantipur correct site/CDN rule, not news, author or lookalike hosts',()=>{
 assert.ok(F.knownPublisherAsset(src,host,base));
 assert.ok(F.knownPublisherAsset(src,'www.ekantipur.com',base));
 assert.equal(F.knownPublisherAsset(editorial,host,base),false);
 assert.equal(F.knownPublisherAsset('https://assets-cdn.ekantipur.com/uploads/source/author/a.jpg',host,base),false);
 assert.equal(F.knownPublisherAsset('https://assets-cdn.ekantipur.com.evil.example/uploads/source/ads/promo.jpg',host,base),false);
 assert.equal(F.knownPublisherAsset(src,'ekantipur.com.evil.example',base),false);
});
test('observed Kantipur banner and top masthead ad wrapper are recognized before figure guard',()=>{
 for(const wrapperClass of ['spo-section banner_spo','header-top-spo desktop-top-spo']){
  const b=banner({wrapperClass});
  b.img.rect={width:0,height:0}; // browser network filtering may already have blocked the creative
  assert.equal(F.bannerTarget(b.wrapper,host,base),b.wrapper);
  assert.equal(F.bannerTarget(b.figure,host,base),b.wrapper);
  assert.equal(F.bannerTarget(b.main,host,base),null);
 }
});
test('Kantipur wrapper cannot hide a normal article image, author photo, or caption',()=>{
 for(const path of [editorial,'https://assets-cdn.ekantipur.com/uploads/source/author/person.jpg']){
  const b=banner({path});assert.equal(F.bannerTarget(b.wrapper,host,base),null);assert.equal(F.bannerTarget(b.figure,host,base),null);
 }
 const b=banner({caption:'A legitimate news photograph'});assert.equal(F.bannerTarget(b.wrapper,host,base),null);assert.equal(F.bannerTarget(b.figure,host,base),null);
});
test('unrelated site cannot use Kantipur-specific wrapper rule',()=>{
 const b=banner();assert.equal(F.bannerTarget(b.wrapper,'other.example','https://other.example/'),null);
});
test('mixed gallery, interactive controls and file-download links are preserved',()=>{
 for(const options of [
  {extra:[el('img',{src:editorial})]},
  {extra:[el('button',{},[],'Next')]},
  {linkAttrs:{download:''}},
  {href:'https://files.example/download'},
  {href:'https://files.example/file.zip'},
  {href:'https://example.com/checkout'}
 ]){
  const b=banner(options);assert.equal(F.bannerTarget(b.wrapper,host,base),null);assert.equal(F.bannerTarget(b.figure,host,base),null);
 }
});
test('Kantipur lazy-loaded ad identified, lazy editorial and mixed candidates preserved',()=>{
 const b=banner({path:'https://assets-cdn.ekantipur.com/placeholder.png',imageAttrs:{'data-src':src}});
 assert.equal(F.bannerTarget(b.wrapper,host,base),b.wrapper);
 const n=banner({imageAttrs:{'data-src':editorial}});assert.equal(F.bannerTarget(n.wrapper,host,base),null);
 const mixed=banner({imageAttrs:{srcset:src+' 1x, '+editorial+' 2x'}});
 assert.equal(F.bannerTarget(mixed.wrapper,host,base),null);assert.equal(F.bannerTarget(mixed.figure,host,base),null);
});
test('generic advertising figure with path + independent slot marker + size detected',()=>{
 const b=banner({path:'https://news.example/uploads/ads/banner.jpg',figureClass:'ad-banner',wrapperClass:'slot'});
 assert.equal(F.bannerTarget(b.figure,'news.example','https://news.example/'),b.wrapper);
 const unmarked=banner({path:'https://news.example/uploads/ads/banner.jpg',wrapperClass:'slot'});
 assert.equal(F.bannerTarget(unmarked.figure,'news.example','https://news.example/'),null);
 const ordinary=banner({path:'https://news.example/uploads/news/ads/story.jpg',figureClass:'ad-banner'});
 assert.equal(F.bannerTarget(ordinary.figure,'news.example','https://news.example/'),null);
});
test('generic square sidebar advertising and named image group outside figure',()=>{
 const source='https://news.example/uploads/bigyaapan/side.gif',b=banner({path:source,wrapperClass:'ad-placement'});
 b.img.rect={width:300,height:300};
 assert.equal(F.bannerTarget(b.wrapper,'news.example','https://news.example/'),b.wrapper);
 const img=el('img',{src:source},[],'',{width:300,height:300});
 const wrapper=el('aside',{class:'ad-slot'},[img]);
 assert.equal(F.bannerTarget(wrapper,'news.example','https://news.example/'),wrapper);
});
test('generic disclosed external sponsored figure and exact label qualify; text, icon or size alone does not',()=>{
 const path='https://news.example/uploads/ads/ad.jpg',b=banner({path,linkAttrs:{rel:'sponsored'},wrapperClass:'slot'});
 assert.equal(F.bannerTarget(b.figure,'news.example','https://news.example/'),b.wrapper);
 const named=banner({path,wrapperClass:'slot',extra:[el('span',{},[],'Advertisement')]});
 assert.equal(F.bannerTarget(named.figure,'news.example','https://news.example/'),named.figure);
 const icon=banner({path,figureClass:'ad-banner'});icon.img.rect={width:48,height:48};
 assert.equal(F.bannerTarget(icon.figure,'news.example','https://news.example/'),null);
 const normal=banner({path:'https://news.example/uploads/photos/photo.jpg',figureClass:'ad-banner'});
 assert.equal(F.bannerTarget(normal.figure,'news.example','https://news.example/'),null);
});
test('new rule blocks only advertising images from matching initiator',()=>{
 const rules=require('../extension/rules/publisher.json');
 const r=rules.find(r=>r.condition.initiatorDomains.includes(host));
 assert.deepEqual(r.condition,{urlFilter:'||assets-cdn.ekantipur.com/uploads/source/ads/',initiatorDomains:[host],resourceTypes:['image']});
});
test('audited new publisher paths are recognized and narrowly scoped',()=>{
 const pairs=[
  ['ratopati.com','https://npcdn.ratopati.com/media/promo/campaign.gif','https://npcdn.ratopati.com/media/news/article.jpg'],
  ['annapurnapost.com','https://adalytics3.prixacdn.net/media/albums/ad.gif','https://adalytics3.prixacdn.net/media/news/photo.jpg'],
  ['baahrakhari.com','https://baahrakhari.com/uploads/bigyaapan/banner.gif','https://baahrakhari.com/uploads/news/photo.jpg'],
  ['kathmandupost.com','https://assets-cdn.kathmandupost.com/uploads/source/ads/ad.jpg','https://assets-cdn.kathmandupost.com/uploads/source/news/photo.jpg']
 ];
 for(const [h,positive,negative] of pairs){
  const b='https://'+h+'/';assert.ok(F.knownPublisherAsset(positive,h,b));assert.equal(F.knownPublisherAsset(negative,h,b),false);
  assert.equal(F.knownPublisherAsset(positive,'unrelated.example',b),false);
  assert.equal(F.knownPublisherAsset(positive,h+'.fake.example',b),false);
 }
});
function imageLink(path,href='https://advertiser.example/'){return el('a',{href},[el('img',{src:path})]);}
test('Ratopati verified promo wrapper recognized independent of dimensions',()=>{
 const img='https://npcdn.ratopati.com/media/promo/campaign.gif',item=el('div',{class:'adv-item','data-adv-id':'17'},[imageLink(img)]);item.querySelector('img').rect={width:0,height:0};
 assert.equal(F.bannerTarget(item,'www.ratopati.com','https://www.ratopati.com/'),item);
 const bad=el('div',{class:'adv-item','data-adv-id':'17'},[imageLink('https://npcdn.ratopati.com/media/news/news.jpg')]);
 assert.equal(F.bannerTarget(bad,'www.ratopati.com','https://www.ratopati.com/'),null);
});
test('Annapurna script-injected CDN campaign, not ordinary photo album',()=>{
 const src='https://adalytics3.prixacdn.net/media/albums/ad.gif',img=el('img',{src}),ad=el('div',{class:'adalytics_ad','data-ad-id':'13'},[img]),outer=el('div',{class:'bigyapan'},[el('div',{class:'adalyticsblock'},[ad])]);
 assert.equal(F.bannerTarget(outer,'annapurnapost.com','https://annapurnapost.com/'),outer);
 assert.equal(F.bannerTarget(outer,'other.example','https://other.example/'),null);
});
test('responsive Baahrakhari banners and Kathmandu Post containers are grouped',()=>{
 for(const [host,cls,src] of [
  ['baahrakhari.com','bigyaapan-item','https://baahrakhari.com/uploads/bigyaapan/creative.gif'],
  ['kathmandupost.com','bg-lightgray full-width text-center','https://assets-cdn.kathmandupost.com/uploads/source/ads/creative.jpg']
 ]){
  const wrapper=el('div',{class:cls},[el('div',{class:'hidden-xs'},[imageLink(src)]),el('div',{class:'visible-xs'},[imageLink(src)])]);
  assert.equal(F.bannerTarget(wrapper,host,'https://'+host+'/'),wrapper);
  const mixed=el('div',{class:cls},[imageLink(src),el('img',{src:'https://'+host+'/uploads/news/photo.jpg'})]);
  assert.equal(F.bannerTarget(mixed,host,'https://'+host+'/'),null);
 }
});
test('Nepal Press exact verified slots use cosmetic blocking; shared uploads never blanket-blocked',()=>{
 const host='www.nepalpress.com',base='https://www.nepalpress.com/',path=base+'wp-content/uploads/2026/12/banner.gif';
 const item=el('div',{class:'gam-each-npad',id:'gam-npad-123'},[imageLink(path)]),wrap=el('div',{class:'gam-npad-position-wrap'},[item]);
 assert.equal(F.bannerTarget(item,host,base),item);
 assert.equal(F.bannerTarget(wrap,host,base),wrap);
 assert.equal(F.knownPublisherAsset(path,host,base),false);
 assert.equal(F.bannerTarget(el('div',{class:'gam-each-npad',id:'gam-npad-123'},[imageLink(path,base+'news/story')]),host,base),null);
 assert.equal(F.bannerTarget(el('div',{class:'gam-each-npad'},[imageLink(path)]),host,base),null);
 const mixed=el('div',{class:'gam-npad-position-wrap'},[item,el('img',{src:path})]);assert.equal(F.bannerTarget(mixed,host,base),null);
});
test('Baahrakhari opening overlay allows only observed non-navigation skip control and known ad images',()=>{
 const host='baahrakhari.com',base='https://baahrakhari.com/',img=el('img',{src:base+'uploads/bigyaapan/roadblock.png'});
 const btn=el('a',{href:'javascript:void(0)',title:'Skip This',class:'close_btn'});
 const figure=el('figure',{class:'bigyaapan-holder'},[img,btn]);
 const original=figure.querySelector.bind(figure);
 figure.querySelector=s=>s===F.BAA_SKIP?btn:original(s);
 const root=el('div',{class:'modalbox'},[figure]);
 assert.equal(F.siteControl(root,host,base),btn);
 assert.equal(F.protectInterstitial(img,host,base,{width:1000,height:800}),true);
 assert.equal(F.siteControl(root,'other.example',base),null);
 btn.attrs.href='https://advertiser.example/';assert.equal(F.siteControl(root,host,base),null);
 btn.attrs.href='javascript:void(0)';img.attrs.src=base+'uploads/news/article.jpg';assert.equal(F.siteControl(root,host,base),null);
});
test('generic CSS background ad requires explicit slot marker and corroborating directory/geometry',()=>{
 const base='https://news.example/',host='news.example';global.getComputedStyle=()=>({backgroundImage:'url("https://news.example/ads/banner.png")'});
 const ad=el('div',{class:'ad-banner'});assert.equal(F.bannerTarget(ad,host,base),ad);
 const logo=el('div',{class:'brand-logo'});assert.equal(F.bannerTarget(logo,host,base),null);
 const panel=el('div',{class:'ad-banner'},[],'Read the full article');assert.equal(F.bannerTarget(panel,host,base),null);
 delete global.getComputedStyle;
});
test('new generic image group uses explicit data slot plus dimensions and ad-only directory',()=>{
 const base='https://news.example/',host='news.example',image=el('img',{src:base+'media/promo/banner.gif'});
 const root=el('div',{'data-adv-id':'24'},[image]);assert.equal(F.bannerTarget(root,host,base),root);
 const normal=el('div',{'data-adv-id':'24'},[el('img',{src:base+'media/news/photo.jpg'})]);assert.equal(F.bannerTarget(normal,host,base),null);
});
