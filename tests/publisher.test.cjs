const {test}=require('node:test'),assert=require('node:assert/strict'),F=require('../extension/first-party.js'),rules=require('../extension/rules/publisher.json');
const host='www.setopati.com',base='https://www.setopati.com/';
test('publisher assets match both spellings, same-site and CDN',()=>{
 for(const path of ['/uploads/bigyaapan/shivam.gif','/uploads/bigyapan/nimb.webp','https://img.setopati.org/uploads/bigyapan/gme.jpg','https://img.setopati.org/uploads/bigyaapan/life.png'])assert.ok(F.knownPublisherAsset(path,host,base),path);
});
test('editorial images, placeholder, unrelated hosts and lookalike paths excluded',()=>{
 for(const path of ['/uploads/posts/coin.jpg','/uploads/authors/person.jpg','/themes/setopati/images/adsthumb/rectangle.png','/uploads/bigyapan-news/news.jpg','https://setopati.com.evil.example/uploads/bigyapan/ad.gif','https://example.com/uploads/bigyapan/ad.gif'])assert.equal(F.knownPublisherAsset(path,host,base),false,path);
 assert.equal(F.knownPublisherAsset('https://setopati.com/uploads/bigyapan/ad.gif','setopati.com.evil.example',base),false);
});
test('scoped network rules only target images initiated by relevant publisher',()=>{
 assert.equal(rules.length,12);
 for(const r of rules){assert.deepEqual(r.condition.resourceTypes,['image']);assert.equal(r.condition.initiatorDomains.length,1);assert.equal(r.action.type,'block');assert.ok(r.condition.urlFilter.endsWith('/'));}
});
function media(attrs={},override={}){
 return {tagName:'IMG',id:'',className:'',textContent:'',getAttribute:k=>attrs[k]||null,hasAttribute:k=>k in attrs,matches:()=>false,closest:()=>null,querySelector:()=>null,querySelectorAll:()=>[],getBoundingClientRect:()=>({width:0,height:0}),...override};
}
test('lazy image paths override placeholder; detached source with zero layout still identified',()=>{
 const img=media({'src':'/themes/setopati/images/adsthumb/rectangle.png','data-src':'/uploads/bigyapan/ad.gif'});
 assert.equal(F.bannerTarget(img,host,base),img);
 const news=media({'src':'/uploads/bigyapan/placeholder.gif','data-src':'/uploads/posts/news.jpg'});
 assert.equal(F.bannerTarget(news,host,base),null);
});
test('mixed responsive image sources and similarly sized news content preserved',()=>{
 const img=media({'srcset':'/uploads/bigyapan/ad.gif 1x, /uploads/posts/news.jpg 2x'});
 assert.equal(F.bannerTarget(img,host,base),null);
 const news=media({src:'/uploads/posts/news.gif'}, {getBoundingClientRect:()=>({width:990,height:120})});
 assert.equal(F.bannerTarget(news,host,base),null);
});
test('unlinked generic ad requires both explicit slot metadata and ad-specific asset path',()=>{
 const size={getBoundingClientRect:()=>({width:990,height:120})};
 const img=media({src:'/bigyapan/ad.gif'},{...size,className:'ad-banner'});
 assert.equal(F.bannerTarget(img,'news.example','https://news.example/'),img);
 assert.equal(F.bannerTarget(media({src:'/bigyapan/ad.gif'},size),'news.example','https://news.example/'),null);
 assert.equal(F.bannerTarget(media({src:'/blog/news.jpg'},{...size,className:'ad-banner'}),'news.example','https://news.example/'),null);
});
test('known background banner detected but text-bearing panels preserved',()=>{
 const ad=media({}, {tagName:'DIV',matches:s=>s==='div,aside,section,a',style:{backgroundImage:'url("/uploads/bigyaapan/ad.gif")'}});
 assert.equal(F.bannerTarget(ad,host,base),ad);
 assert.equal(F.bannerTarget({...ad,textContent:'Read article'},host,base),null);
});
test('publisher container collapse stops before header and navigation',()=>{
 const img=media({src:'/uploads/bigyapan/ad.gif'});
 const wrapper={matches:s=>s==='a,div,aside,section,picture',closest:()=>null,querySelector:()=>null,children:[img],textContent:''};
 const page={...wrapper,children:[wrapper],matches:s=>s==='a,div,aside,section,picture'||s.includes('.mast-head-ad')};
 img.parentElement=wrapper;wrapper.parentElement=page;
 assert.equal(F.bannerTarget(img,host,base),wrapper);
});
