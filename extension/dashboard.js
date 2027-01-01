"use strict";
let current=null,working=false,counts={advertising:0,tracking:0,diagnostics:0,easylist:0,publisher:0};
const SETTINGS=["enabled","network","cosmetic","firstParty","tracking","diagnostics","native","overlays","ml","expanded","popups","betting","preserveLinks","video","accelerate"];
const categories=[["display","Display & banner"],["native","Sponsored / native"],["overlay","Pop-up & overlay"],["video","Video ad elements"],["custom","Custom rules"]];
const fmtDate=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
function chart(days){
  const values=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);return {day:d.toLocaleDateString(undefined,{weekday:"short"}),date:fmtDate(d),value:days[fmtDate(d)]||0};});
  const max=Math.max(...values.map(x=>x.value),1);
  $("chart").replaceChildren();
  for(const v of values){const col=node("div",undefined,"chart-col"),bar=node("div",undefined,"bar"+(v.value?"":" zero"));bar.style.height=Math.max(2,Math.round(106*v.value/max))+"px";bar.title=v.date+": "+fmt(v.value)+" hidden";col.append(node("div",fmt(v.value),"bar-label"),bar,node("div",v.day,"day-label"));$("chart").append(col);}
}
function categoryView(st){
  $("categories").replaceChildren();const total=Math.max(st.hidden||0,1);
  for(const [key,label] of categories){const v=st.categories[key]||0,wrap=node("div",undefined,"cat-row"),line=node("div",undefined,"row"),track=node("div",undefined,"track"),bar=node("span");line.append(node("span",label),node("strong",fmt(v),"num"));bar.style.width=Math.min(100,v/total*100)+"%";track.append(bar);wrap.append(line,track);$("categories").append(wrap);}
}
function list(id,entries,display,remove){
  const root=$(id);root.replaceChildren();if(!entries.length){root.append(node("p","No rules added.","small"));return;}
  entries.forEach((entry,i)=>{const row=node("div",undefined,"list-row"),text=node("span",display(entry),"rule-text"),btn=node("button","Remove","remove");btn.type="button";btn.setAttribute("aria-label","Remove "+display(entry));btn.onclick=()=>remove(i);row.append(text,btn);root.append(row);});
}
function draw(data){current=data.settings;
  for(const id of SETTINGS)$(id).checked=!!current[id];
  for(const input of document.querySelectorAll('input[name="mode"]'))input.checked=input.value===current.mode;
  $("statusPill").classList.toggle("inactive",!current.enabled);$("statusText").textContent=current.enabled?"Protection active":"Protection paused";$("heroTitle").textContent=current.enabled?"A quieter, cleaner web.":"Protection is paused";
  const st=data.stats;$("hidden").textContent=fmt(st.hidden);$("scanned").textContent=fmt(st.scanned);
  $("rulesCount").textContent=fmt(data.rulesets.reduce((a,k)=>a+(counts[k]||0),0)+(current.enabled&&current.network?current.domains.length:0));$("trustedCount").textContent=fmt(current.allow.length);
  $("popupCount").textContent=fmt(st.popups);$("bettingCount").textContent=fmt(st.bettingPopups);$("videoCount").textContent=fmt(st.videoActions);chart(st.days);categoryView(st);
  for(const [id,key] of [["allowList","allow"],["privacyAllowList","privacyAllow"],["domainList","domains"],["popupDomainList","popupDomains"],["strictSourceList","strictSources"],["popupAllowList","popupAllowed"]])list(id,current[key],v=>v,i=>patch({[key]:current[key].filter((_,j)=>i!==j)}));
  list("selectorList",current.selectors,r=>r.host+"  ·  "+r.selector,i=>patch({selectors:current.selectors.filter((_,j)=>i!==j)}));
}
async function refresh(){if(working)return;try{draw(await send("status"));}catch(e){notify(e.message,true);}}
async function perform(fn,msg){if(working)return false;working=true;try{await fn();notify(msg);return true;}catch(e){notify(e.message,true);return false;}finally{working=false;await refresh();}}
async function patch(p){return perform(()=>send("patch",{patch:p}),"Settings saved. Reload affected pages if needed.");}
for(const id of SETTINGS)$(id).onchange=()=>patch({[id]:$(id).checked});
for(const input of document.querySelectorAll('input[name="mode"]'))input.onchange=()=>patch({mode:input.value});
$("refresh").onclick=refresh;
for(const [form,input,key] of [["allowForm","allowInput","allow"],["privacyAllowForm","privacyAllowInput","privacyAllow"],["domainForm","domainInput","domains"],["popupDomainForm","popupDomainInput","popupDomains"],["strictSourceForm","strictSourceInput","strictSources"],["popupAllowForm","popupAllowInput","popupAllowed"]]){
  $(form).onsubmit=async e=>{e.preventDefault();if(!current)return;const h=validateHost($(input).value);if(!h)return notify("Enter a domain like example.com, with no path or port.",true);if(current[key].includes(h))return notify("This domain is already in the list.");if(current[key].length>=500)return notify("Domain list is full (500 entries).",true);if(await patch({[key]:[...current[key],h]}))$(input).value="";};
}
$("selectorForm").onsubmit=async e=>{e.preventDefault();if(!current)return;let h=validateHost($("selectorHost").value),sel=$("selectorInput").value.trim();if(!h)return notify("Enter a valid website domain.",true);if(!sel||sel.length>350||/^(\*|html|body|main)$/i.test(sel))return notify("Choose a specific CSS selector under 350 characters.",true);
  try{document.querySelector(sel);}catch{return notify("Invalid CSS selector.",true);}
  if(current.selectors.some(r=>r.host===h&&r.selector===sel))return notify("This selector is already saved.");
  if(current.selectors.length>=200)return notify("Custom selector list is full.",true);
  if(await patch({selectors:[...current.selectors,{host:h,selector:sel}]}))$("selectorInput").value="";
};
$("analyze").onclick=()=>{const r=AB_ENGINE.lexical($("sample").value);$("result").replaceChildren(node("strong",r.recognized?r.score+"/100":"No match"),node("div",r.recognized?fmt(r.recognized)+" recognized features · text score":"No learned terms in sample","small"));};
$("export").onclick=()=>{if(!current)return;const url=URL.createObjectURL(new Blob([JSON.stringify({version:2,settings:current},null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="ai-blocker-settings.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
$("importBtn").onclick=()=>$("importFile").click();
$("importFile").onchange=async()=>{try{const file=$("importFile").files[0];if(!file)return;if(file.size>200000)throw Error("Settings file is too large.");let json=JSON.parse(await file.text());if(json.version!==2||!json.settings||typeof json.settings!=="object")throw Error("Choose an AI Blocker v2 settings export.");if(confirm("Replace your current settings and custom rules?"))await patch(json.settings);}catch(e){notify(e.message,true);}finally{$("importFile").value="";}};
$("reset").onclick=()=>{if(confirm("Clear all local activity counters?"))perform(()=>send("reset"),"Activity statistics cleared.");};
$("defaults").onclick=()=>{if(confirm("Restore default settings and remove all site rules?"))perform(()=>send("restoreDefaults"),"Default settings restored.");};
const links=[...document.querySelectorAll(".nav-link")];function setNav(){const active=location.hash||"#overview";for(const a of links)a.classList.toggle("active",a.hash===active);}addEventListener("hashchange",setNav);setNav();
(async()=>{try{for(const k of Object.keys(counts))counts[k]=(await (await fetch("rules/"+k+".json")).json()).length;const meta=await (await fetch("rules/easylist-meta.json")).json();$("filterInfo").textContent=fmt(meta.networkRules)+" compiled rules · "+fmt(meta.hostEntries)+" host entries · "+fmt(meta.scopedSelectors)+" scoped selectors. Snapshot: "+meta.modified;}catch{}await refresh();})();
chrome.storage.onChanged.addListener((changes,area)=>{if(area==="local"&&(changes.settings||changes.stats))refresh();});
