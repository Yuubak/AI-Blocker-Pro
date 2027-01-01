/* Reversible cosmetic filtering, batched DOM scanning, and manual selection. */
(()=>{"use strict";
const E=globalThis.AB_ENGINE;
const P=globalThis.AB_POPUP;
const V=globalThis.AB_VIDEO;
const F=globalThis.AB_FIRST_PARTY;
const CI=globalThis.AB_COSMETIC_INDEX;
const CATS=["display","native","overlay","video","custom"];
const NATIVE_SLOT=".sponsored-ad,[data-testid=sponsored-card],ytd-promoted-sparkles-web-renderer,ytd-in-feed-ad-layout-renderer,ytd-promoted-sparkles-text-search-renderer,shreddit-ad-post,.promotedlink";
const SLOT='ins.adsbygoogle,[data-ad-client],[data-ad-slot],[data-google-query-id],[data-ad-unit],[data-ad-format],[data-advertisement="true"],[data-testid="ad-banner"],[data-testid="ad-card"],[data-testid="sponsored-card"],.adsbygoogle,.ad-banner,.ad-container,.ad-slot,.ad-unit,.advertisement,.sponsored-ad,.video-ad,.ytp-ad-overlay-container,.ytp-ad-image-overlay,.ytp-ad-text-overlay,.ytd-display-ad-renderer,ytd-promoted-sparkles-web-renderer,ytd-in-feed-ad-layout-renderer,ytd-ad-slot-renderer,ytd-promoted-sparkles-text-search-renderer,.google-auto-placed,shreddit-ad-post,.promotedlink';
const AD_MODAL=".ad-modal,.ad-popup,.popup-ad,.ad-popover,.ad-interstitial,.interstitial-ad,.advertisement-modal,.advertisement-popup,[data-ad-overlay],[data-ad-popup],[data-ad-interstitial]";
const PLAYER_GUARD=V?.ROOT||".html5-video-player,.video-js,.jwplayer,[data-player]";
function playerProtected(el){return el.matches(PLAYER_GUARD)||!!(el.childElementCount&&el.querySelector(PLAYER_GUARD))||!!(el.closest(PLAYER_GUARD)&&V&&(el.matches(V.SKIP)||el.querySelector(V.SKIP)||el.matches(V.CLOSE)||el.querySelector(V.CLOSE)||el.querySelector("video")));}
const SAFE="html,body,main,nav,header,footer,form,input,textarea,button,select,dialog,[role=navigation],[role=main],[role=dialog],[contenteditable=true],[role=search],video,audio,script,style,link,meta";
const CARD="article,li,[role=listitem],[role=article],[data-testid*=card],[data-testid*=post],.card,.post,.result,[data-ad]";
const CANDIDATE="dialog,[role=dialog],div,section,aside,article,li,span,small,p,label,iframe,ins,img,a,figure,[role=figure],video,object,embed,ul,[data-ad],[data-ad-slot],[aria-label],[data-testid],ytd-ad-slot-renderer,ytd-promoted-sparkles-web-renderer,ytd-in-feed-ad-layout-renderer,ytd-promoted-sparkles-text-search-renderer,ytd-display-ad-renderer";
let settings=null,enabled=false,topHost="",refreshVersion=0,scheduled=false,picking=false,picker=null;
let listIndex={size:0,matches:()=>false},isActive=false;
const reportEvent=async event=>{try{await chrome.runtime.sendMessage({type:"event",event});}catch{}};
const videoController=V?.controller(document,()=>reportEvent("video"))||{tick(){}};
setInterval(()=>{try{videoController.tick(isActive&&settings?.video,settings?.accelerate);}catch{}},250);
addEventListener("pagehide",()=>videoController.stop?.());
addEventListener("ab-pro-popup-blocked",e=>{if(isActive&&settings?.popups)reportEvent(e.detail==="betting"?"bettingPopup":"popup");});
function popupPolicy(){window.dispatchEvent(new CustomEvent("ab-pro-popup-policy",{detail:JSON.stringify({on:!!(isActive&&settings?.popups),betting:settings?.betting!==false,preserve:settings?.preserveLinks!==false,strict:settings?.preserveLinks===false&&(settings?.strictSources||[]).some(h=>topHost===h||topHost.endsWith("."+h))})}));}
// Privacy-preserving landing check: only a yes/no signal leaves this document.
// The worker closes a tab only if it has an independently established fresh opener.
let lastLandingURL="",lastLandingCheck=0;
async function checkLanding(){
 if(window!==window.top||!isActive||!settings?.popups||!settings?.betting||!document.body)return;
 const title=document.title||"",site=document.querySelector('meta[property="og:site_name"]')?.content||"",heading=document.querySelector("h1")?.textContent?.trim()||"";
 if(!P?.brandInText([title,site,heading].join(" ")))return;
 const url=location.href;if(url===lastLandingURL&&Date.now()-lastLandingCheck<3000)return;
 lastLandingURL=url;lastLandingCheck=Date.now();
 const actions=[...document.querySelectorAll("button,a[role=button],a[href],input[type=submit]")].slice(0,250).map(e=>(e.textContent||e.value||e.getAttribute("aria-label")||"").trim().slice(0,70));
 if(P.landingBetting({title,siteName:site,heading,body:(document.body.innerText||"").slice(0,4000),actions})){
  try{await chrome.runtime.sendMessage({type:"bettingLanding"});}catch{}
 }
}
setInterval(()=>checkLanding().catch(()=>{}),1500);

let hidden=new Map(),roots=new Set(),walkers=[],dirty=new Set(),seen=new WeakMap(),watched=new WeakSet(),observers=[],customRules=[],delta={scanned:0,categories:Object.fromEntries(CATS.map(c=>[c,0]))};
const flush=async()=>{
  if(!delta.scanned&&!Object.values(delta.categories).some(Boolean))return;
  const batch=delta;delta={scanned:0,categories:Object.fromEntries(CATS.map(c=>[c,0]))};
  try{await chrome.runtime.sendMessage({type:"record",...batch});}catch{}
};
setInterval(flush,2000);
addEventListener("pagehide",flush);
function safe(el){
  // Never hide normal players, form inputs, navigation or consent/auth controls.
  if(playerProtected(el))return true;
  if(CI?.protectsStructure(el))return true;
  if(el.matches("dialog,[role=dialog]")&&explicit(el)&&!el.querySelector("form,input,textarea,select"))return false;
  if(explicit(el)&&!el.matches("html,body,main,nav,header,footer,form,input,textarea,select,button,video,audio"))return !!el.closest("form,[contenteditable=true]");
  return el.matches(SAFE)||!!el.closest("form,[contenteditable=true],nav,[role=navigation],header,footer,[role=search]");
}
function restore(el){
  let r=hidden.get(el);if(!r)return;
  if(el.style.getPropertyValue("display")==="none"&&el.style.getPropertyPriority("display")==="important"){
    if(r.display)el.style.setProperty("display",r.display,r.priority);else el.style.removeProperty("display");
  }
  hidden.delete(el);
}
function restoreAll(){for(const el of hidden.keys())restore(el);}
function hide(el,category){
  if(!el.isConnected||hidden.has(el)||el===document.body||el===document.documentElement||!el.style||el.closest("[data-ab-picker]"))return;
  for(let a=el.parentElement;a;a=a.parentElement)if(hidden.has(a))return;
  // Count one parent removal rather than counting each already-hidden child again.
  if(el.style.getPropertyValue("display")==="none")return;
  hidden.set(el,{display:el.style.getPropertyValue("display"),priority:el.style.getPropertyPriority("display")});
  el.style.setProperty("display","none","important");
  delta.categories[category||"display"]++;
}
function explicit(el){
  // A native ad tag is always strong evidence, but an ordinary #ad policy page is not.
  if(el.matches(SLOT)||el.matches(AD_MODAL))return true;
  const h=location.hostname;
  if(/(^|\.)google\.[a-z.]+$/.test(h)&&el.matches("#tads,#tadsb,[data-text-ad]"))return true;
  if((h==="bing.com"||h.endsWith(".bing.com"))&&el.matches(".b_ad"))return true;
  if((h==="duckduckgo.com"||h.endsWith(".duckduckgo.com"))&&el.matches('[data-testid="ad"]'))return true;
  return false;
}
function meta(el){return [el.id,typeof el.className==="string"?el.className:"",el.getAttribute("data-testid"),el.getAttribute("data-ad"),el.getAttribute("aria-label"),el.getAttribute("title")].join(" ").slice(0,900);}
function directText(el){
  let t="";for(const n of el.childNodes)if(n.nodeType===3)t+=n.textContent+" ";
  return t.trim().slice(0,400);
}
function shortText(el){return (el.textContent||"").trim().slice(0,500);}
function markerLabel(el){if(el.childElementCount>2)return false;return E.isLabel(shortText(el))||E.isLabel(el.getAttribute("aria-label"));}
function sources(el){return ["src","data-src","data-ad-url"].map(a=>el.getAttribute(a)).filter(Boolean).map(v=>{try{return new URL(v,location.href).href;}catch{return ""}});}
function labelTarget(label){
  let node=label.parentElement;
  for(let n=0;node&&n<6;n++,node=node.parentElement){
    if(safe(node)||node.matches("main,body,html"))return null;
    if(explicit(node))return node;
    if(!node.matches("div,section,aside,article,li,[role=listitem],[role=article]"))continue;
    const rect=node.getBoundingClientRect();
    if(rect.width<65||rect.height<35||rect.height>850||rect.width*rect.height>innerWidth*innerHeight*.88)continue;
    if(node.querySelector("form,input,textarea,[contenteditable=true]"))continue;
    const text=(node.textContent||"").trim();
    if(text.length>950||node.querySelectorAll("article").length>1||node.querySelectorAll("a[href]").length>10)continue;
    const content=node.querySelector("a[href],img,video,h2,h3,h4")||text.length>35;
    if(content&&(node.matches(CARD)||E.hasMarker(meta(node))||node.querySelector("img,video")||node.querySelector("a[href]")))return node;
  }
  return null;
}
function applyList(el){
  if(!listIndex.size||!listIndex.matches(el))return false;
  if(CI?.protectsStructure(el)||el.matches(PLAYER_GUARD)||playerProtected(el))return false;
  if(el.matches("dialog,[role=dialog]")&&!explicit(el))return false;
  const r=el.getBoundingClientRect();if(r.width*r.height>innerWidth*innerHeight*.94&&!explicit(el))return false;
  if(!settings.overlays&&["fixed","sticky"].includes(getComputedStyle(el).position))return false;
  if(!settings.native&&el.matches(NATIVE_SLOT))return false;
  hide(el,el.matches(AD_MODAL)?"overlay":el.matches(NATIVE_SLOT)?"native":"display");return true;
}
function applyCustom(el){
  for(const selector of customRules){try{if(el.matches(selector)){hide(el,"custom");return true;}}catch{}}
  return false;
}
const viewport=()=>({width:innerWidth,height:innerHeight});
const firstParty=F?.controller(document,location.hostname,location.href,()=>{delta.categories.overlay++;});
function firstPartyTick(){try{firstParty?.tick(enabled&&settings?.firstParty!==false&&settings?.overlays,viewport());}catch{}}
setInterval(firstPartyTick,300);
addEventListener("DOMContentLoaded",firstPartyTick);
addEventListener("load",e=>{if(enabled&&e.target?.tagName==="IMG")mark(e.target);},true);
function evaluate(el){
  if(!enabled||!(el instanceof Element)||!el.isConnected||hidden.has(el))return;
  if(el.shadowRoot){watch(el.shadowRoot);if(!seen.has(el.shadowRoot)){seen.set(el.shadowRoot,1);enqueueRoot(el.shadowRoot);}}
  if(!el.matches(CANDIDATE)&&!explicit(el)&&!customRules.length&&!listIndex.size)return;
  if(el.closest("[data-ab-picker]"))return;
  if(applyCustom(el))return;
  if(playerProtected(el))return;
  // Protect the publisher's dismissal controls from generic cosmetic removal.
  if(F?.protectInterstitial(el,location.hostname,location.href,viewport()))return;
  if(F&&settings.firstParty!==false){
    const target=F.bannerTarget(el,location.hostname,location.href);
    if(target){hide(target,"display");return;}
  }
  if(applyList(el))return;
  if(!el.matches(CANDIDATE)&&!explicit(el))return;
  if(el.matches("video,audio")&&settings.video&&!el.closest(PLAYER_GUARD)&&(sources(el).some(E.knownHost)||[...el.querySelectorAll("source[src]")].some(n=>sources(n).some(E.knownHost)))){hide(el,"video");return;}
  if(safe(el))return;
  // Avoid scanning descendants of filtered elements.
  for(let p=el.parentElement;p;p=p.parentElement)if(hidden.has(p))return;
  const m=meta(el),isSlot=explicit(el),known=sources(el).some(E.knownHost),nativeSlot=el.matches(NATIVE_SLOT);
  const label=markerLabel(el);
  const marker=E.hasMarker(m),own=directText(el),promo=E.PROMO.test(own),card=el.matches(CARD);
  if(!isSlot&&!known&&!label&&!marker&&!promo&&!(settings.mode==="strict"&&card))return;
  const text=shortText(el),fingerprint=[m,text,isSlot,known,label].join("|");
  if(seen.get(el)===fingerprint)return;
  seen.set(el,fingerprint);delta.scanned++;
  if(nativeSlot&&!settings.native&&!known)return;
  if(label&&settings.native&&el.matches("span,small,p,label,div,aside,section,article,li,a")){
    const target=labelTarget(el);
    if(target){hide(target,"native");return;}
  }
  const rect=el.getBoundingClientRect();
  const style=getComputedStyle(el);
  const overlay=el.matches(AD_MODAL)||el.matches("dialog,[role=dialog]")||style.position==="fixed"||style.position==="sticky"||style.position==="absolute"&&Number(style.zIndex)>20;
  const media=el.matches("iframe,video,embed,object")||/video[-_ ]?ad|ytp-ad/i.test(m);
  const tooLarge=(!isSlot&&!known&&(rect.height>950||(rect.width*rect.height>innerWidth*innerHeight*.92&&!overlay)))||(!isSlot&&!known&&el.querySelectorAll("article").length>1);
  const f={metadata:m,knownDomain:known,explicitAd:isSlot,nativeSlot,label:false,text,width:Math.round(rect.width),height:Math.round(rect.height),overlay,media,card,emptySlot:!text&&el.childElementCount<=1,tooLarge};
  const r=E.classify(f,settings);
  if(r.hide)hide(el,r.category);
}
function enqueueRoot(root){
  if(!enabled||!root||roots.has(root))return;
  if(root instanceof Element&&!root.isConnected)return;
  // Some sites create thousands of nodes per second. Fall back to a bounded sweep.
  if(roots.size>400){roots.clear();walkers=[];roots.add(document);schedule();return;}
  roots.add(root);schedule();
}
function mark(el,deep=false){
  if(!enabled||!el)return;
  if(el.nodeType===1){dirty.add(el);if(deep)enqueueRoot(el);if(dirty.size>1000){dirty.clear();enqueueRoot(document);}}
  schedule();
}
function schedule(){
  if(scheduled||!enabled)return;
  scheduled=true;
  const cb=()=>{scheduled=false;work();};
  if("requestIdleCallback" in window)requestIdleCallback(cb,{timeout:150});
  else setTimeout(cb,35);
}
function evaluateSafely(el){
 // A malformed custom element or unsupported page API must not terminate the queue.
 try{evaluate(el);}catch{}
}
function work(){
  if(!enabled)return;
  const start=performance.now();let count=0;
  for(const el of dirty){dirty.delete(el);evaluateSafely(el);if(++count>=120||performance.now()-start>12)break;}
  while(count<180&&performance.now()-start<12){
    if(!walkers.length){
      let r=roots.values().next().value;if(!r)break;roots.delete(r);
      if(r instanceof Element){evaluateSafely(r);count++;}
      walkers.push(document.createTreeWalker(r,NodeFilter.SHOW_ELEMENT));
    }
    const w=walkers[0],el=w.nextNode();if(!el){walkers.shift();continue;}
    evaluateSafely(el);count++;
  }
  for(const el of hidden.keys())if(!el.isConnected)hidden.delete(el);
  if(roots.size||dirty.size||walkers.length)schedule();
}
function watch(root){
  if(watched.has(root))return;watched.add(root);
  const mo=new MutationObserver(records=>{
    if(!enabled)return;
    for(const r of records){
      const target=r.target instanceof Element?r.target:r.target.parentElement;
      if(target){
        // Ignore our own display/opacity style changes; observe actual inline background changes.
        if(r.type==="attributes"&&r.attributeName==="style"){
          const bg=v=>(String(v||"").match(/(?:^|;)\s*background(?:-image)?\s*:[^;]+/gi)||[]).join(";");
          if(bg(r.oldValue)===bg(target.getAttribute("style")))continue;
        }
        if(target.tagName==="SOURCE"){const img=target.closest("picture")?.querySelector("img");if(img)mark(img,true);}
        // If an element is recycled by a single-page feed, restore it and reevaluate when semantic content changes.
        for(let p=target,n=0;p&&n<5;p=p.parentElement,n++){
          if(hidden.has(p)){restore(p);seen.delete(p);mark(p,true);}
          else mark(p);
        }
      }
      for(const node of r.addedNodes)if(node.nodeType===1)enqueueRoot(node);
    }
  });
  mo.observe(root,{subtree:true,childList:true,characterData:true,attributes:true,attributeOldValue:true,attributeFilter:["class","id","src","data-src","data-lazy-src","data-original","data-srcset","data-background","data-bg","style","aria-label","data-testid","data-ad","data-ad-slot","data-ad-id","data-adv-id","data-ad-unit","data-google-query-id","href","rel","alt","srcset","title","role","download","tabindex","contenteditable"]});
  observers.push(mo);
}
async function refresh(){
  const v=++refreshVersion;
  try{
    const result=await chrome.runtime.sendMessage({type:"policy"});
    if(v!==refreshVersion||!result?.settings)return;
    const before=settings,previous=enabled;
    settings=result.settings;topHost=result.host;isActive=result.active;popupPolicy();videoController.tick(isActive&&settings.video,settings.accelerate);
    listIndex=CI?.build(result.list,document)||{size:0,matches:()=>false};
    enabled=result.active&&settings.cosmetic;
    const relevant=JSON.stringify([settings.native,settings.overlays,settings.ml,settings.mode,settings.selectors,settings.expanded,settings.video,settings.firstParty])!==JSON.stringify(before&&[before.native,before.overlays,before.ml,before.mode,before.selectors,before.expanded,before.video,before.firstParty]);
    customRules=settings.selectors.filter(r=>(topHost===r.host||topHost.endsWith("."+r.host))&&(location.hostname===r.host||location.hostname.endsWith("."+r.host))).map(r=>r.selector).filter(s=>{try{document.querySelector(s);return true;}catch{return false;}});
    if(!enabled){restoreAll();dirty.clear();roots.clear();walkers=[];cancelPick();}
    else if(!previous||relevant){
      if(previous&&relevant)restoreAll();
      seen=new WeakMap();dirty.clear();roots.clear();walkers=[];watch(document);enqueueRoot(document);
    }
  }catch{}
}
chrome.storage.onChanged.addListener((changes,area)=>{if(area==="local"&&changes.settings)refresh();});
function uniqueSelector(el){
  if(el.id){const id="#"+CSS.escape(el.id);if(document.querySelectorAll(id).length===1)return id;}
  const attr=el.getAttribute("data-testid");if(attr){const sel='[data-testid="'+CSS.escape(attr)+'"]';if(document.querySelectorAll(sel).length===1)return sel;}
  const parts=[];
  for(let n=0;el&&el!==document.body&&n<10;n++,el=el.parentElement){
    let part=CSS.escape(el.localName);
    if(el.id){part+="#"+CSS.escape(el.id);parts.unshift(part);break;}
    const siblings=el.parentElement?[...el.parentElement.children].filter(x=>x.localName===el.localName):[];
    if(siblings.length>1)part+=":nth-of-type("+(siblings.indexOf(el)+1)+")";
    parts.unshift(part);
    const selector=parts.join(" > ");if(document.querySelectorAll(selector).length===1)return selector;
  }
  const selector=parts.join(" > ");return selector&&document.querySelectorAll(selector).length===1?selector:"";
}
function cancelPick(){
  if(!picking)return;picking=false;
  document.removeEventListener("mousemove",movePick,true);document.removeEventListener("click",choosePick,true);document.removeEventListener("keydown",keyPick,true);
  picker?.remove();picker=null;
}
let selected=null;
function movePick(e){
  const el=e.target instanceof Element?e.target:null;
  if(!el||!picker||el.closest("[data-ab-picker]")||el===document.body||el===document.documentElement)return;
  selected=el;const r=el.getBoundingClientRect(),outline=picker.firstChild;
  Object.assign(outline.style,{left:r.left+"px",top:r.top+"px",width:r.width+"px",height:r.height+"px"});
}
function keyPick(e){if(e.key==="Escape")cancelPick();}
async function choosePick(e){
  if(!selected)return;
  e.preventDefault();e.stopImmediatePropagation();
  const el=selected,sel=uniqueSelector(el);cancelPick();
  if(!sel)return;
  try{let response=await chrome.runtime.sendMessage({type:"pickRule",selector:sel});if(response?.error)throw Error(response.error);await refresh();if(enabled)hide(el,"custom");}catch(err){console.warn("AI Blocker selection:",err.message);}
}
function startPick(){
  if(picking||!enabled||!document.body)return false;
  picking=true;selected=null;picker=document.createElement("div");picker.setAttribute("data-ab-picker","");
  Object.assign(picker.style,{position:"fixed",inset:"0",zIndex:"2147483647",pointerEvents:"none"});
  const outline=document.createElement("div");Object.assign(outline.style,{position:"fixed",boxSizing:"border-box",border:"2px solid #22d19d",background:"rgba(34,209,157,.13)"});
  const panel=document.createElement("div");panel.textContent="AI Blocker · Click an element to hide it  |  Esc to cancel";
  Object.assign(panel.style,{position:"fixed",top:"12px",left:"50%",transform:"translateX(-50%)",padding:"11px 18px",borderRadius:"12px",background:"#102c28",color:"#fff",font:"600 13px system-ui",boxShadow:"0 4px 24px #0005"});
  picker.append(outline,panel);document.body.append(picker);
  document.addEventListener("mousemove",movePick,true);document.addEventListener("click",choosePick,true);document.addEventListener("keydown",keyPick,true);
  return true;
}
chrome.runtime.onMessage.addListener((m,sender,reply)=>{
  if(sender.id!==chrome.runtime.id)return;
  if(m.type==="pick"&&window===window.top){reply({ok:startPick()});}
  if(m.type==="rescan"){if(enabled){seen=new WeakMap();enqueueRoot(document);}reply({ok:enabled});}
});
refresh();
})();
