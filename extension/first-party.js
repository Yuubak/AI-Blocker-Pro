/* First-party ad slots and user-visible interstitial skip controls.
   No image downloads, OCR, or page-script replacement. */
(function(g){
"use strict";
const PUBLISHERS=g.AB_PUBLISHER_SITES||(typeof module!=="undefined"?require("./publisher-sites.js"):[]);
const REGIONAL_SLOTS=[
 ["ratopati.com","div.adv-item[data-adv-id],div.full-banner-adv,div.sidebar-adv,div.dnn-ad-placeholder"],
 ["annapurnapost.com","div.adalytics_ad[data-ad-id],div.adalyticsblock,div.bigyapan,div.ap__fwBigyapan"],
 ["baahrakhari.com","div.bigyaapan-item,div.bigyaapan-box,section.bigyaapan-section"],
 ["kathmandupost.com","div.bg-lightgray.full-width.text-center"]
];
const NP_SLOT="div.gam-each-npad[id^='gam-npad-'],div.gam-npad-position-wrap";
const BAA_ROAD="div.modalbox";
const BAA_FIGURE="figure.bigyaapan-holder";
const BAA_SKIP=".close-box a.close_btn[title='Skip This']";
const KANTIPUR_BANNER="div.spo-section.banner_spo,div.header-top-spo";
const FIGURE="figure,[role=figure]";
const SITE_BANNER=".okam-ad-position-wrap,.okam-each-ad";
const SITE_ROAD="#ok18-roadblock-wrap .ok_roadblock[data-roadblock-id]";
const SITE_SKIP=".ok_roadblok_skip";
const ROAD='.ad-interstitial,.interstitial-ad,.ad-roadblock,.roadblock-ad,.welcome-ad,.interstitial-ad-wrapper,[data-ad-type="interstitial"],.advertisement-popup,.advertisement-modal,.ad-popup,.ad-modal,[data-ad-interstitial],[data-ad-overlay],[data-ad-popup]';
const BLOCKED_CONTENT='form,input,textarea,select,[contenteditable=true],nav,[role=navigation],h1,h2,h3,h4,h5,h6,figcaption,[role=main],main,article,header,footer,button,[role=button]';
const HARD_CONTEXT='nav,[role=navigation],footer,form,[contenteditable=true],[role=button],[role=search],[role=tab],[role=dialog],[role=menu],button,[download]';
const SAFE_CONTEXT=HARD_CONTEXT+","+FIGURE;
const RISK=/(?:paywall|subscribe|subscription|sign[ -]?in|log[ -]?in|cookie|consent|verify|captcha|password|age verification|access denied|privacy choices|checkout|payment)/i;
const AD_PATH=/(?:^|[\/_.-])(?:ads|adverts|advertisements?|bigyapan|bigyaapan|vigyapan|vigyaapan|विज्ञापन|publicidad|werbung|ad[-_]?banners?|banner[-_]?ads?|ad[-_]?creatives?|sponsored[-_]?banners?|advertising[-_]?banners?)(?:[\/_.-]|$)/i;
const AD_DIR=/(?:^|\/)(?:ads|adverts|advertisements?|promo|promos|ad[-_]?creatives?|ad[-_]?banners?|bigyapan|bigyaapan|vigyapan|vigyaapan|विज्ञापन|publicidad|werbung|annonces)(?:\/)/i;
const EDITORIAL_DIR=/(?:^|\/)(?:news|posts?|articles?|authors?|gallery|editorial|photo[-_]?feature|avatars?)(?:\/)/i;
const AD_LABEL=/^(?:advertisement|advertising|paid advertisement|sponsored advertisement|विज्ञापन|publicidad|werbung|annonce)$/i;
const AD_META=/(?:^|[\s_-])(?:ad[-_]?banner|banner[-_]?ad|ad[-_]?position|ad[-_]?placement|ad[-_]?slot|ad[-_]?wrapper|ad[-_]?creative|adv[-_]?item|adv[-_]?slot|adv[-_]?banner|bigyaapan[-_](?:item|box|slot|holder)|bigyapan[-_](?:item|box|slot|holder)|advertisement[-_]?slot|advertisement[-_]?banner|sponsored[-_]?banner)(?:[\s_-]|$)/i;
const PROMO=/विशेष अफर|अहिले नै किन्नुहोस्|\b(?:buy now|shop now|limited[ -]time|special offer|claim (?:your|now)|registration bonus|talk to a counsellor|cashback|discount|save \d+%)\b/i;
const KEEP=/\b(?:logo|icon|avatar|profile|app store|google play|chart|diagram|infographic|map|screenshot|news photo)\b/i;
const norm=s=>String(s||"").trim().replace(/\s+/g," ").toLowerCase();
const ok=h=>h==="onlinekhabar.com"||h.endsWith(".onlinekhabar.com");
function url(value,base){try{const u=new URL(value,base);return /^https?:$/.test(u.protocol)?u:null;}catch{return null;}}
function externalLink(value,base){const a=url(value,base),b=url(base,base);if(!a||!b)return false;const x=a.hostname.replace(/^www\./,""),y=b.hostname.replace(/^www\./,"");return x!==y&&!x.endsWith("."+y)&&!y.endsWith("."+x);}
function bannerEvidence(f){
 if(f.protected||!f.imageOnly||f.hasDownload||f.keepMedia)return false;
 const w=f.width||0,h=f.height||0;
 // Dimensions are corroboration only; an ordinary wide photo or GIF is not an ad.
 const bannerSize=(w>=220&&h>=30&&h<=320&&w/h>=3.4)||(w>=230&&h>=180&&w<=380&&h<=650);
 if(!bannerSize)return false;
 const namedPath=(AD_PATH.test(f.assetPath||"")&&!/(?:ads?|advertis(?:ing|ement))[-_](?:policy|guide|news|article|settings|info)/i.test(f.assetPath||""));
 const namedMeta=AD_META.test(f.metadata||"");
 const named=namedPath||namedMeta;
 const sponsored=/(?:^|\s)sponsored(?:\s|$)/i.test(f.rel||"");
 return (namedPath&&namedMeta)||(f.external&&named)||(sponsored&&named)||(f.external&&sponsored)||(f.external&&PROMO.test(f.alt||"")&&w/h>=3.4);
}
function siteBanner(el,host,base){
 if(within(host,"ekantipur.com")&&el.matches(KANTIPUR_BANNER))return adImageGroup(el,host,base,true)?el:null;
 for(const [domain,selector] of REGIONAL_SLOTS)if(within(host,domain)&&el.matches(selector))return adImageGroup(el,host,base,true)?el:null;
 // Nepal Press shares the same WordPress upload directory for editorial material.
 // Match only verified slot markup; never block /wp-content/uploads/ or all GIFs.
 if(within(host,"nepalpress.com")&&el.matches(NP_SLOT)){
  const items=el.matches("div.gam-each-npad[id^='gam-npad-']")?[el]:[...el.querySelectorAll("div.gam-each-npad[id^='gam-npad-']")];
  if(!items.length||!items.every(x=>adImageGroup(x,host,base,false,true)))return null;
  if([...el.querySelectorAll("img")].some(img=>!items.includes(img.closest("div.gam-each-npad[id^='gam-npad-']"))))return null;
  if(!adImageGroup(el,host,base,false,true))return null;
  return el;
 }
 if(!ok(host)||!el.matches(SITE_BANNER)||el.querySelector(BLOCKED_CONTENT))return null;
 if(!el.querySelector('img,iframe,video,object,embed'))return null;
 return el;
}
const within=(host,domain)=>host===domain||host.endsWith("."+domain);
function knownPublisherAsset(value,host,base){
 const u=url(value,base);if(!u)return false;
 return PUBLISHERS.some(p=>within(host.toLowerCase(),p.site)&&within(u.hostname,p.assetHost)&&u.pathname.toLowerCase().startsWith(p.path));
}
function srcsetValues(value){return String(value||"").split(",").map(v=>v.trim().split(/\s+/)[0]).filter(Boolean);}
function assets(el,base){
 if(el.tagName==="IMG"){
  const picture=el.closest("picture"), sources=picture?[...picture.querySelectorAll("source")]:[];
  const lazy=[...["data-src","data-lazy-src","data-original"].map(k=>el.getAttribute(k)),...srcsetValues(el.getAttribute("data-srcset")),...sources.flatMap(n=>srcsetValues(n.getAttribute("data-srcset")))].filter(Boolean);
  // Do not mistake a site's shared lazy-loading placeholder for an actual ad.
  const regular=[el.currentSrc,el.getAttribute("src"),...srcsetValues(el.getAttribute("srcset")),...sources.flatMap(n=>srcsetValues(n.getAttribute("srcset")))].filter(Boolean);
  const all=lazy.length?lazy:regular;
  return [...new Set(all.map(v=>url(v,base)?.href).filter(Boolean))];
 }
 let bg=el.style?.backgroundImage||"";
 if(!bg&&!el.getAttribute("data-background")&&!el.getAttribute("data-bg")&&AD_META.test([el.id,el.className].join(" "))){
  try{bg=getComputedStyle(el).backgroundImage||"";}catch{}
 }
 const inline=[...bg.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)].map(m=>m[1]);
 return [...new Set([el.getAttribute("data-background"),el.getAttribute("data-bg"),...inline].filter(Boolean).map(v=>url(v,base)?.href).filter(Boolean))];
}
function cleanWrapper(el,media){
 return !el.querySelector(BLOCKED_CONTENT)||el===media;
}
function collapse(media){
 let target=media;
 // Only collapse otherwise empty, single-child ad containers. Never collapse page regions.
 for(let n=0;n<3;n++){
  const p=target.parentElement;
  if(!p||!p.matches("a,div,aside,section,picture")||p.matches("[download],[role=button],[role=main],.mast-head-ad,.top-main-ads")||p.closest(SAFE_CONTEXT)||p.children.length!==1||p.children[0]!==target||norm(p.textContent)||!cleanWrapper(p,media))break;
  target=p;
 }
 return target;
}
const FILE_PATH=/\.(?:jpe?g|png|gif|webp|svg|pdf|zip|rar|7z|tar|gz|txt|docx?|xlsx?|pptx?|mp4|mkv|mp3|apk|exe)$/i;
function usableAdLink(a,base){
 const href=url(a.getAttribute("href"),base);
 if(!href||a.matches("[download],[role=button]")||FILE_PATH.test(href.pathname))return false;
 if(/(?:^|\/)(?:download|downloads|login|signin|sign-in|checkout|payment|subscribe|account)(?:\/|$)/i.test(href.pathname)||href.searchParams.has("download"))return false;
 return !RISK.test([a.getAttribute("aria-label"),a.getAttribute("title")].join(" "));
}
function adImageGroup(root,host,base,knownOnly=false,verifiedSlot=false){
 // An ad figure is an isolated image group, never a story, gallery, form or player.
 if(root.closest(HARD_CONTEXT)||root.matches("[download],[role=button]")||
    root.querySelector(BLOCKED_CONTENT+",video,audio,svg,iframe,object,embed,canvas,[role=link],[tabindex],a[download]"))return false;
 const label=norm(root.textContent);
 if(label&&!AD_LABEL.test(label))return false;
 const images=[...root.querySelectorAll("img")];
 if(!images.length||images.length>4)return false;
 const outer=root.closest("a[href]");
 if(outer)return false;
 const links=[...root.querySelectorAll("a[href]")];
 if(links.some(a=>!a.querySelector("img")||(!usableAdLink(a,base)&&!(knownOnly&&!a.matches("[download],[role=button]")&&["#","javascript:void(0)"].includes(a.getAttribute("href"))))))return false;
 if(links.length>images.length)return false;
 // Every image and every responsive candidate must be a confirmed advertisement.
 const all=images.map(img=>({img,values:assets(img,base)}));
 if(all.every(({values})=>values.length&&values.every(v=>knownPublisherAsset(v,host,base))))return true;
 if(knownOnly)return false;
 if(verifiedSlot){
  // Only used for verified Nepal Press ad wrappers; same-site links must not be
  // accidentally treated as ad destinations. Images must be actual image uploads.
  return links.length>0&&links.every(a=>externalLink(a.getAttribute("href"),base))&&all.every(({img,values})=>links.includes(img.closest("a[href]"))&&values.length&&values.every(v=>{
   const u=url(v,base);return within(u.hostname,"nepalpress.com")&&u.pathname.startsWith("/wp-content/uploads/")&&/\.(?:gif|png|jpe?g|webp|avif)$/i.test(u.pathname);
  }));
 }
 // For unknown publishers, require a dedicated directory AND independent slot/disclosure
 // evidence AND banner geometry. The ordinary global banner heuristic is too weak here.
 const rootMeta=[root.id,root.className,root.parentElement?.id,root.parentElement?.className].join(" ");
 return all.every(({img,values})=>{
  if(!values.length||!values.every(v=>{const path=decodeSafe(url(v,base).pathname);return AD_DIR.test(path)&&!EDITORIAL_DIR.test(path);}))return false;
  const a=img.closest("a[href]"),href=a&&url(a.getAttribute("href"),base);
  if(a&&!links.includes(a))return false;
  const meta=[rootMeta,img.id,img.className,a?.id,a?.className].join(" ");
  const alt=[img.getAttribute("alt"),img.getAttribute("title"),a?.getAttribute("aria-label")].join(" ");
  if(KEEP.test(alt+" "+meta))return false;
  const rect=img.getBoundingClientRect(),w=rect.width||img.naturalWidth||0,h=rect.height||img.naturalHeight||0;
  const size=(w>=220&&h>=30&&h<=320&&w/h>=3.4)||(w>=230&&h>=180&&w<=380&&h<=650);
  const sponsor=!!a&&/(?:^|\s)sponsored(?:\s|$)/i.test(a.getAttribute("rel")||"")&&externalLink(href?.href,base);
  return size&&(AD_META.test(meta)||root.matches("[data-ad-slot],[data-adv-id],[data-ad-id]")||!!label||sponsor);
 });
}
function advertisingFigure(el,host,base){
 const figure=el.matches(FIGURE);
 const namedGroup=el.matches("div,aside,section")&&(AD_META.test([el.id,el.className].join(" "))||el.matches("[data-ad-slot],[data-adv-id],[data-ad-id]"));
 if((!figure&&!namedGroup)||el.closest(HARD_CONTEXT)||!adImageGroup(el,host,base))return null;
 return collapse(el);
}
function bannerTarget(el,host,base){
 const site=siteBanner(el,host,base);if(site)return site;
 const figure=advertisingFigure(el,host,base);if(figure)return figure;
 const image=el.tagName==="IMG",background=el.matches("div,aside,section,a")&&(el.style?.backgroundImage?.includes("url(")||el.hasAttribute("data-background")||el.hasAttribute("data-bg")||AD_META.test([el.id,el.className].join(" ")));
 if((!image&&!background)||el.closest(SAFE_CONTEXT)||el.matches("[download],[role=button]"))return null;
 if(!image&&(el.querySelector(BLOCKED_CONTENT+",img,picture,video,audio,svg,a[href],iframe")||norm(el.textContent)))return null;
 const a=el.closest('a[href]');
 if(a&&(a.matches('[download],[role=button]')||a.closest(SAFE_CONTEXT)||a.querySelector(BLOCKED_CONTENT)||a.querySelector("button,video,audio,svg")||norm(a.textContent)||a.querySelectorAll("img").length>(image?1:0)))return null;
 const href=a?url(a.getAttribute("href"),base):null;
 if(a&&!usableAdLink(a,base))return null;
 const values=assets(el,base);if(!values.length)return null;
 const alt=[el.getAttribute("alt"),el.getAttribute("title"),a?.getAttribute("aria-label")].join(" ");
 const meta=[a?.id,a?.className,el.id,el.className,el.parentElement?.className].join(" ");
 if(KEEP.test(alt+" "+meta))return null;
 if(values.every(v=>knownPublisherAsset(v,host,base))){
  let target=collapse(el);
  for(let p=target.parentElement,n=0;p&&n<2;p=p.parentElement,n++){
   if(!p.matches("div,aside,section")||p.matches(".mast-head-ad,.top-main-ads,[role=main]")||!adImageGroup(p,host,base,true))break;
   target=p;
  }
  return target;
 }
 const rect=el.getBoundingClientRect(),w=rect.width||el.naturalWidth||0,h=rect.height||el.naturalHeight||0;
 if(values.every(v=>bannerEvidence({imageOnly:true,external:!!href&&externalLink(href.href,base),width:w,height:h,assetPath:decodeSafe(url(v,base).pathname),metadata:meta,rel:a?.getAttribute("rel"),alt})))return collapse(el);
 return null;
}
function decodeSafe(s){try{return decodeURIComponent(s);}catch{return s;}}
function visible(el){
 if(!el?.isConnected||!el.getClientRects().length)return false;
 const s=getComputedStyle(el),r=el.getBoundingClientRect();
 return s.display!=="none"&&s.visibility!=="hidden"&&s.opacity!=="0"&&r.width>0&&r.height>0;
}
function actionSafe(el,base){
 if(!el||el.disabled||el.getAttribute("aria-disabled")==="true"||el.closest("form")||el.matches('[type=submit],[download]'))return false;
 if(el.matches("a[href]")){const raw=el.getAttribute("href");if(raw!=="#"&&raw!=="")return false;if(el.getAttribute("target"))return false;}
 return /^(?:skip this|skip ad|skip advertisement|close ad|close advertisement|विज्ञापन छोड्नुहोस्)$/i.test(norm(el.textContent||el.getAttribute("aria-label")));
}
function explicitLabel(root){
 // Only short standalone labels, not occurrences of the word in articles or terms.
 for(const el of root.querySelectorAll("span,div,p,label,small,h2,h3")){
  if(el.childElementCount===0&&visible(el)&&/^(?:advertisement|advertising|paid advertisement|विज्ञापन)$/i.test(norm(el.textContent)))return true;
 }
 return false;
}
function genericControl(root,base,viewport){
 if(!root.matches(ROAD)||root.querySelector("form,input,textarea,select,main,article,nav,[contenteditable=true]")||RISK.test([root.id,root.className,root.innerText?.slice(0,1500)].join(" ")))return null;
 const r=root.getBoundingClientRect(),s=getComputedStyle(root);
 if(!((s.position==="fixed"||s.position==="absolute"||root.getAttribute("role")==="dialog")&&r.width*r.height>=viewport.width*viewport.height*.30))return null;
 if(!root.querySelector("img,iframe")||!explicitLabel(root))return null;
 return [...root.querySelectorAll('button,[role=button],a[href]')].find(el=>actionSafe(el,base)&&visible(el))||null;
}
function baaFigure(root,host,base){
 if(!within(host,"baahrakhari.com")||!root.matches(BAA_ROAD)||root.querySelector("form,input,textarea,select,main,article,nav,[contenteditable=true]"))return null;
 const figure=root.querySelector(BAA_FIGURE);
 if(!figure)return null;
 const imgs=[...figure.querySelectorAll("img")];
 if(!imgs.length||!imgs.every(img=>{const v=assets(img,base);return v.length&&v.every(u=>knownPublisherAsset(u,host,base));}))return null;
 const btn=figure.querySelector(BAA_SKIP);
 if(!btn||btn.getAttribute("href")!=="javascript:void(0)"||btn.getAttribute("target")||btn.getAttribute("download")!==null||btn.getAttribute("aria-disabled")==="true"||btn.disabled)return null;
 return btn;
}
function siteControl(root,host,base){
 const baa=baaFigure(root,host,base);if(baa)return baa;
 if(!ok(host)||!root.matches(SITE_ROAD))return null;
 const label=root.querySelector(".ok_rb_advtitle"),btn=root.querySelector(SITE_SKIP);
 if(!label||!/^advertisement\s+skip this$/i.test(norm(label.textContent))||!root.querySelector(".ok_rb_img_desktop img,.ok_rb_img_mobile img,.roadImg")||!actionSafe(btn,base))return null;
 return btn;
}
function roadRoot(el,host){
 const baa=within(host,"baahrakhari.com")&&el.closest(BAA_ROAD);
 if(baa)return baa;
 const site=ok(host)&&el.closest(SITE_ROAD);
 if(site)return site;
 return el.closest(ROAD);
}
function protectInterstitial(el,host,base,viewport){
 if(ok(host)&&el.matches("#ok18-roadblock-wrap"))return true;
 const root=roadRoot(el,host);if(!root)return false;
 // Keep the exact site roadblock and its descendants intact even while hidden/initializing.
 return (ok(host)&&root.matches(SITE_ROAD))||!!baaFigure(root,host,base)||!!genericControl(root,base,viewport);
}
function controller(doc,host,base,onDismiss,now=()=>Date.now()){
 let entries=new Map();
 function tick(on,viewport){
  if(!on){entries.clear();return;}
  if(!doc.body||doc.readyState==="loading")return;
  for(const [root,state] of entries){
   if(!visible(root)){if(state.attempts)onDismiss();entries.delete(root);}
  }
  const roots=[...doc.querySelectorAll(ok(host)?SITE_ROAD+","+ROAD:within(host,"baahrakhari.com")?BAA_ROAD+","+ROAD:ROAD)].slice(0,40);
  for(const root of roots){
   if(!visible(root))continue;
   const btn=siteControl(root,host,base)||genericControl(root,base,viewport);
   if(!btn||!visible(btn))continue;
   const t=now(),state=entries.get(root)||{attempts:0,last:-Infinity};
   if(state.attempts>=3||t-state.last<1000)continue;
   state.attempts++;state.last=t;entries.set(root,state);
   // Use the publisher's own skip action; never directly hide a gate or manipulate its state.
   try{btn.click();}catch{}
  }
 }
 return {tick};
}
g.AB_FIRST_PARTY={bannerEvidence,bannerTarget,knownPublisherAsset,assets,siteBanner,advertisingFigure,adImageGroup,KANTIPUR_BANNER,FIGURE,REGIONAL_SLOTS,NP_SLOT,BAA_ROAD,BAA_FIGURE,BAA_SKIP,externalLink,actionSafe,siteControl,genericControl,protectInterstitial,controller,SITE_BANNER,SITE_ROAD,ROAD};
if(typeof module!=="undefined")module.exports=g.AB_FIRST_PARTY;
})(globalThis);
