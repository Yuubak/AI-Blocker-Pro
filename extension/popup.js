"use strict";
let tab={},current=null,working=false;
async function render(){
  if(working)return;
  try{tab=await activeTab();const data=await send("status",{tabId:tab.id});current=data.settings;
    const h=getHost(tab.url),allowed=current.allow.some(d=>matchHost(h,d)),on=current.enabled&&!allowed;
    $("site").textContent=h||"Browser page";$("site").title=h;
    $("enabled").checked=current.enabled;$("network").checked=current.network;$("cosmetic").checked=current.cosmetic;$("popups").checked=current.popups;$("betting").checked=current.betting;$("preserveLinks").checked=current.preserveLinks;$("strictSite").checked=!current.preserveLinks&&current.strictSources.some(d=>matchHost(h,d));$("strictSite").disabled=!h||!validateHost(h)||!on||!current.popups||current.preserveLinks;$("video").checked=current.video;
    $("sitePrivacy").checked=!!h&&on&&!current.privacyAllow.some(d=>matchHost(h,d))&&(current.tracking||current.diagnostics);$("sitePrivacy").disabled=!h||!validateHost(h)||!on||!(current.tracking||current.diagnostics);
    $("siteEnabled").disabled=!h||!current.enabled||!validateHost(h);$("siteEnabled").checked=!!h&&on;
    $("status").classList.toggle("inactive",!on);$("statusText").textContent=on?"Protection active":"Protection paused";
    $("heroTitle").textContent=on?"A cleaner web.":allowed?"This site is trusted.":"Protection paused.";
    $("heroDesc").textContent=on?"Block intrusive ads and keep browsing.":allowed?"Ads are allowed on this website and its subdomains.":"Turn protection back on at any time.";
    $("pageHidden").textContent=fmt(data.page.hidden);$("totalHidden").textContent=fmt(data.stats.hidden);$("mode").textContent=modes(current)+" mode";
    $("pick").disabled=$("rescan").disabled=!h||!on||!current.cosmetic;
  }catch(e){notify(e.message,true);}
}
async function patch(changes){
  if(working)return;working=true;notify("");
  try{await send("patch",{patch:changes});notify("Settings applied. Reload the page to retry blocked requests.");}
  catch(e){notify(e.message,true);}finally{working=false;await render();}
}
for(const id of ["enabled","network","cosmetic","popups","betting","preserveLinks","video"])$(id).addEventListener("change",()=>patch({[id]:$(id).checked}));
$("siteEnabled").addEventListener("change",()=>{if(!current)return;const h=getHost(tab.url);const matching=current.allow.filter(d=>matchHost(h,d));const next=$("siteEnabled").checked?current.allow.filter(d=>!matching.includes(d)):[...current.allow,h];patch({allow:next});});
$("sitePrivacy").addEventListener("change",()=>{if(!current)return;const h=getHost(tab.url);if(!validateHost(h))return;const next=$("sitePrivacy").checked?current.privacyAllow.filter(d=>!matchHost(h,d)):[...current.privacyAllow,h];patch({privacyAllow:next});});
$("strictSite").addEventListener("change",()=>{
 if(!current)return;const h=getHost(tab.url);
 if($("strictSite").checked){if(!confirm("Block all website-created new tabs from "+h+"? Some normal links and sign-in windows may also be blocked.")){$("strictSite").checked=false;return;}patch({strictSources:[...current.strictSources,h]});}
 else patch({strictSources:current.strictSources.filter(d=>!matchHost(h,d))});
});
async function dashboard(){await chrome.runtime.openOptionsPage();window.close();}
$("dashboard").onclick=$("openDashboard").onclick=dashboard;
async function action(type){try{const r=await chrome.tabs.sendMessage(tab.id,{type},{frameId:0});if(!r?.ok)throw Error("Page is unavailable or protection is paused.");if(type==="pick")window.close();else notify("Page scan started.");}catch(e){notify("Reload this website first, then try again.",true);}}
$("pick").onclick=()=>action("pick");$("rescan").onclick=()=>action("rescan");
render();setInterval(render,2000);
