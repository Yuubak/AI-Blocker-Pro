"use strict";
importScripts("popup-policy.js");
const P=globalThis.AB_POPUP;
const DNR=chrome.declarativeNetRequest;
const DEFAULTS={enabled:true,network:true,cosmetic:true,firstParty:true,tracking:true,diagnostics:false,privacyAllow:[],native:true,overlays:true,ml:true,expanded:true,popups:true,betting:true,preserveLinks:true,popupAllowed:[],popupDomains:[],strictSources:[],video:true,accelerate:false,mode:"balanced",allow:[],domains:[],selectors:[]};
const TYPES=["sub_frame","script","image","stylesheet","xmlhttprequest","media","font","ping","websocket","other"];
const CATS=["display","native","overlay","video","custom"];
const staticRules=["advertising","tracking","easylist","diagnostics","publisher"];
let filterCache=null;
async function filterData(){if(!filterCache)filterCache=Promise.all(["easylist-cosmetic.json","popup-hosts.json"].map(async f=>(await (await fetch(chrome.runtime.getURL("rules/"+f))).json()))).catch(e=>{filterCache=null;throw e});return filterCache;}
let chain=Promise.resolve();
const serialized=fn=>{const next=chain.then(fn);chain=next.catch(e=>console.warn("AI Blocker:",e.message));return next;};
function host(v){try{return new URL(v).hostname.toLowerCase();}catch{return "";}}
function validHost(v){
  let str=String(v||"").trim().toLowerCase().replace(/^https?:\/\//,"").replace(/\/$/,"").replace(/^\*\./,"").replace(/\.$/,"");
  if(str.length>253||!str.includes(".")||!str.split(".").every(x=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(x)))return "";
  return str;
}
function domainMatches(a,b){return a===b||a.endsWith("."+b);}
function uniq(a){return [...new Set(a)];}
function sanitize(s){
  const o=Object.fromEntries(Object.keys(DEFAULTS).map(k=>[k,s&&Object.hasOwn(s,k)?s[k]:DEFAULTS[k]]));
  for(const key of ["enabled","network","cosmetic","firstParty","tracking","diagnostics","native","overlays","ml","expanded","popups","betting","preserveLinks","video","accelerate"])o[key]=typeof o[key]==="boolean"?o[key]:DEFAULTS[key];
  o.mode=o.mode==="strict"?"strict":"balanced";
  for(const k of ["allow","domains","popupDomains","strictSources","popupAllowed","privacyAllow"])o[k]=uniq((Array.isArray(o[k])?o[k]:[]).map(validHost).filter(Boolean)).slice(0,500);
  o.selectors=(Array.isArray(o.selectors)?o.selectors:[]).filter(v=>v&&validHost(v.host)&&typeof v.selector==="string"&&v.selector.trim().length>0&&v.selector.length<=350&&!/^(\*|html|body|main)$/i.test(v.selector.trim())).slice(0,200).map(v=>({host:validHost(v.host),selector:v.selector.trim()}));
  return o;
}
async function cfg(){const {settings}=await chrome.storage.local.get("settings");return sanitize(settings);}
function active(s,h){return s.enabled&&!s.allow.some(a=>domainMatches(h,a));}
function day(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");}
function empty(){return {hidden:0,scanned:0,categories:{display:0,native:0,overlay:0,video:0,custom:0},days:{},popups:0,bettingPopups:0,videoActions:0};}
async function stats(){const {stats:s}=await chrome.storage.local.get("stats");return s||empty();}
async function syncRules(s){
  let wanted=[];
  if(s.enabled&&s.network){wanted.push("advertising");if(s.expanded)wanted.push("easylist");}
  if(s.enabled&&s.tracking)wanted.push("tracking");
  if(s.enabled&&s.diagnostics)wanted.push("diagnostics");
  if(s.enabled&&s.network&&s.firstParty)wanted.push("publisher");
  const enabled=await DNR.getEnabledRulesets();
  const enableRulesetIds=wanted.filter(id=>!enabled.includes(id)),disableRulesetIds=enabled.filter(id=>staticRules.includes(id)&&!wanted.includes(id));
  if(enableRulesetIds.length||disableRulesetIds.length)await DNR.updateEnabledRulesets({enableRulesetIds,disableRulesetIds});
  const rules=[];
  if(s.enabled){
    if(s.network&&s.domains.length)rules.push({id:100,priority:50,action:{type:"block"},condition:{requestDomains:s.domains,resourceTypes:TYPES}});
    // Restore only the matched privacy endpoints for an exempt initiator.
    // Custom blocks (priority 50) and full trust (100) retain their precedence.
    if(s.privacyAllow.length){
      let id=1000;
      for(const name of ["tracking","diagnostics"]){
        if(!s[name])continue;
        const response=await fetch(chrome.runtime.getURL("rules/"+name+".json"));
        const list=await response.json();
        for(const rule of list)rules.push({id:id++,priority:10,action:{type:"allow"},condition:{...rule.condition,initiatorDomains:s.privacyAllow}});
      }
    }
    if(s.allow.length){
      rules.push({id:1,priority:100,action:{type:"allowAllRequests"},condition:{requestDomains:s.allow,resourceTypes:["main_frame"]}});
      rules.push({id:2,priority:100,action:{type:"allow"},condition:{initiatorDomains:s.allow,resourceTypes:TYPES}});
    }
  }
  const old=await DNR.getDynamicRules();
  if(old.length||rules.length)await DNR.updateDynamicRules({removeRuleIds:old.map(x=>x.id),addRules:rules});
  // The native badge is a network-rule action count, separate from DOM statistics.
  await DNR.setExtensionActionOptions({displayActionCountAsBadgeText:true}).catch(()=>{});
  await chrome.action.setBadgeBackgroundColor({color:"#147d64"}).catch(()=>{});
}
async function save(s){
  const next=sanitize(s),previous=await cfg();
  try{await syncRules(next);await chrome.storage.local.set({settings:next});}
  catch(e){await syncRules(previous).catch(()=>{});throw e;}
  return next;
}
async function pageStats(tabId){
  if(!Number.isInteger(tabId))return {hidden:0,scanned:0};
  const key="page:"+tabId;
  return (await chrome.storage.session.get(key))[key]||{hidden:0,scanned:0};
}
function count(v,max){return Number.isInteger(v)&&v>=0?Math.min(v,max):0;}
async function record(m,sender){
  const tab=sender.tab;
  if(!Number.isInteger(tab?.id)||!/^https?:/.test(tab.url||""))return false;
  const settings=await cfg();
  if(!active(settings,host(tab.url))||!settings.cosmetic)return false;
  const cats={};for(const c of CATS)cats[c]=count(m.categories?.[c],500);
  const hidden=Object.values(cats).reduce((a,b)=>a+b,0),scanned=count(m.scanned,10000);
  if(!hidden&&!scanned)return true;
  const st=await stats();st.hidden+=hidden;st.scanned+=scanned;
  for(const c of CATS)st.categories[c]=(st.categories[c]||0)+cats[c];
  const today=day();st.days[today]=(st.days[today]||0)+hidden;
  for(const k of Object.keys(st.days).sort().slice(0,-30))delete st.days[k];
  const page=await pageStats(tab.id);page.hidden+=hidden;page.scanned+=scanned;
  await chrome.storage.local.set({stats:st});
  await chrome.storage.session.set({["page:"+tab.id]:page});
  return true;
}
async function initialize(){const s=await cfg();await syncRules(s);await chrome.storage.local.set({settings:s});}
chrome.runtime.onInstalled.addListener(()=>serialized(initialize).catch(console.warn));
chrome.runtime.onStartup.addListener(()=>serialized(initialize).catch(console.warn));
chrome.tabs.onUpdated.addListener((id,info)=>{if(info.status==="loading")serialized(()=>chrome.storage.session.remove("page:"+id));});
chrome.tabs.onRemoved.addListener(id=>serialized(()=>chrome.storage.session.remove("page:"+id)));
chrome.runtime.onMessage.addListener((m,sender,reply)=>{
  if(!m||sender.id!==chrome.runtime.id)return false;
  serialized(async()=>{
    const s=await cfg();
    if(m.type==="policy"){
      const h=host(sender.tab?.url||sender.url);
      let list=[];
      if(active(s,h)&&s.cosmetic&&s.expanded){
        try{const [data]=await filterData();const fh=host(sender.url)||h;const parts=fh.split(".");const chain=parts.map((_,i)=>parts.slice(i).join(".")).filter(x=>x.includes("."));const except=new Set([...(data.exceptions["*"]||[]),...chain.flatMap(x=>data.exceptions[x]||[])]);list=chain.some(x=>data.disableAll?.includes(x))?[]:[...new Set([...(chain.some(x=>data.disableGeneric?.includes(x))?[]:data.generic),...chain.flatMap(x=>data.scoped[x]||[])])].filter(x=>!except.has(x));}catch{}
      }
      return {settings:s,host:h,active:active(s,h),list};
    }
    if(m.type==="record")return {ok:await record(m,sender)};
    if(m.type==="bettingLanding"&&sender.tab&&sender.frameId===0){
      const id=sender.tab.id,r=await getCandidate(id),h=P.host(sender.url),current=P.host(sender.tab.url);
      // Accept only the current top-level document, not a stale ad iframe or prior page.
      if(r&&h&&h===current&&sender.url.split("#")[0]===sender.tab.url.split("#")[0]&&Date.now()<r.expires&&s.popups&&s.betting&&active(s,r.source)&&active(s,h)&&!P.matches(h,s.popupAllowed)){
        await closePopup(id,"betting");return {ok:true};
      }
      return {ok:false};
    }
    if(m.type==="event"&&sender.tab&&active(s,host(sender.tab.url))){
      if((m.event==="popup"||m.event==="bettingPopup")&&s.popups||m.event==="video"&&s.video){const st=await stats(),key=m.event==="video"?"videoActions":"popups";st[key]=(st[key]||0)+1;if(m.event==="bettingPopup")st.bettingPopups=(st.bettingPopups||0)+1;await chrome.storage.local.set({stats:st});return {ok:true};}
      return {ok:false};
    }
    if(m.type==="pickRule"&&sender.tab){
      const h=validHost(host(sender.tab.url)),selector=String(m.selector||"");
      if(!h||!selector||selector.length>350||/^(\*|html|body|main)$/i.test(selector.trim()))throw Error("This element cannot be saved as a site rule.");
      if(s.selectors.length>=200)throw Error("Custom selector limit reached.");
      if(!s.selectors.some(v=>v.host===h&&v.selector===selector))s.selectors.push({host:h,selector});
      return {settings:await save(s)};
    }
    // Only the extension's own UI can change global configuration/statistics.
    if(!sender.url?.startsWith(chrome.runtime.getURL("")))throw Error("Not an extension page");
    if(m.type==="status"){
      return {settings:s,stats:await stats(),page:await pageStats(m.tabId),rulesets:await DNR.getEnabledRulesets()};
    }
    if(m.type==="patch")return {settings:await save({...s,...m.patch})};
    if(m.type==="reset"){
      await chrome.storage.local.set({stats:empty()});await chrome.storage.session.clear();return {ok:true};
    }
    if(m.type==="restoreDefaults")return {settings:await save(DEFAULTS)};
    throw Error("Unknown request");
  }).then(x=>reply(x),e=>reply({error:e.message||String(e)}));
  return true;
});

// Browser-level selective redirect guard. WebRequest listeners are observational
// (no blocking permission): they reveal redirects before a landing page commits.
const POPUP_TTL=120000,BIRTH_TTL=30000,popupKey=id=>"popup-watch:"+id,birthKey=id=>"popup-birth:"+id;
async function getCandidate(id){return (await chrome.storage.session.get(popupKey(id)))[popupKey(id)];}
async function clearCandidate(id){await chrome.storage.session.remove(popupKey(id));}
async function getBirth(id){return (await chrome.storage.session.get(birthKey(id)))[birthKey(id)];}
async function setCandidate(id,source){
 const old=await getCandidate(id);
 if(old&&Date.now()<old.expires)return old;
 const state={source,expires:Date.now()+POPUP_TTL};await chrome.storage.session.set({[popupKey(id)]:state});return state;
}
async function closePopup(id,reason){
 await clearCandidate(id);await chrome.storage.session.remove(birthKey(id));
 try{await chrome.tabs.remove(id);const st=await stats();st.popups=(st.popups||0)+1;if(reason==="betting")st.bettingPopups=(st.bettingPopups||0)+1;await chrome.storage.local.set({stats:st});}catch{}
}
async function checkPopup(id,url,title=""){
 const r=await getCandidate(id);if(!r)return;
 if(Date.now()>=r.expires){await clearCandidate(id);return;}
 const s=await cfg();if(!s.popups||!active(s,r.source))return;
 const dest=P.host(url);
 if(dest&&(!active(s,dest)||P.matches(dest,s.popupAllowed)))return;
 if(P.strict(r.source,s)){await closePopup(id,P.betting(dest)&&s.betting?"betting":"strict");return;}
 if(!dest)return;
 // Do not treat a legitimate same-domain redirect as a generic advertising destination.
 const same=domainMatches(dest,r.source)||domainMatches(r.source,dest);
 let reason=P.urlReason(url,s,null);
 if(!reason&&s.betting&&P.titleBetting(title))reason="betting";
 // Broad mode uses the legacy popup list. Selective mode avoids generic redirector closures.
 if(!reason&&!same&&!s.preserveLinks){try{const [,list]=await filterData();reason=P.urlReason(url,s,new Set(list));}catch{}}
 if(reason&&(!same||reason==="betting"||reason==="custom"))await closePopup(id,reason);
}
async function register(id,opener,url){
 if(!Number.isInteger(id)||!Number.isInteger(opener)||id===opener)return;
 try{const target=await chrome.tabs.get(id);if(!target)return;const source=await chrome.tabs.get(opener);const h=P.host(source.url)||P.host(source.pendingUrl);if(!h)return;
  await setCandidate(id,h);await checkPopup(id,url);
  if(await getCandidate(id)){const tab=await chrome.tabs.get(id);await checkPopup(id,tab.pendingUrl||tab.url,tab.pendingUrl&&tab.pendingUrl!==tab.url?"":tab.title);}
 }catch{}
}
chrome.tabs.onCreated?.addListener(tab=>serialized(async()=>{
 if(!Number.isInteger(tab.id))return;
 await chrome.storage.session.set({[birthKey(tab.id)]:Date.now()});
 if(Number.isInteger(tab.openerTabId))await register(tab.id,tab.openerTabId,tab.pendingUrl||tab.url);
}));
chrome.webNavigation?.onCreatedNavigationTarget?.addListener(d=>serialized(()=>register(d.tabId,d.sourceTabId,d.url)));
chrome.tabs.onUpdated.addListener((id,info,tab)=>{if(info.url||info.title)serialized(async()=>{
 if(await getCandidate(id)){let url=info.url||tab?.url; if(!url){try{url=(await chrome.tabs.get(id)).url}catch{}}await checkPopup(id,url,info.title||"");}
});});
chrome.webNavigation?.onCommitted?.addListener(d=>{if(d.frameId!==0)return;serialized(async()=>{
 if(["typed","auto_bookmark","keyword","keyword_generated","generated"].includes(d.transitionType)){await clearCandidate(d.tabId);await chrome.storage.session.remove(birthKey(d.tabId));return;}
 await checkPopup(d.tabId,d.url);
});});
async function observeRequest(d){
 if(d.tabId<0)return;
 let candidate=await getCandidate(d.tabId);
 // No-opener fallback: a *fresh* tab + an HTTP(S) request initiator is evidence
 // of page-created navigation. Manually opened/address-bar tabs have no such initiator.
 if(!candidate){const born=await getBirth(d.tabId),source=P.host(d.initiator);
  if(Number.isFinite(born)&&Date.now()-born<BIRTH_TTL&&source){await setCandidate(d.tabId,source);candidate=await getCandidate(d.tabId);}
 }
 if(!candidate)return;
 await checkPopup(d.tabId,d.url);
 if(d.redirectUrl&&await getCandidate(d.tabId))await checkPopup(d.tabId,d.redirectUrl);
}
const navFilter={urls:["http://*/*","https://*/*"],types:["main_frame"]};
chrome.webRequest?.onBeforeRequest?.addListener(d=>serialized(()=>observeRequest(d)),navFilter);
chrome.webRequest?.onBeforeRedirect?.addListener(d=>serialized(()=>observeRequest(d)),navFilter);
chrome.tabs.onRemoved.addListener(id=>serialized(async()=>{await clearCandidate(id);await chrome.storage.session.remove(birthKey(id));}));
