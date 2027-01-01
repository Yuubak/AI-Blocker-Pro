/* Main-world protection: suppress identified gambling promos, script popunders and strict-site new windows.
   Page events are a best-effort bridge, not a security boundary. */
(()=>{
"use strict";
let enabled=false,betting=true,strict=false,preserve=true;
const original=window.open;
const P=globalThis.AB_POPUP;
addEventListener("ab-pro-popup-policy",e=>{
  if(e.detail==="on"||e.detail==="off"){enabled=e.detail==="on";betting=true;strict=false;preserve=false;return;}
  try{const p=JSON.parse(e.detail);enabled=p.on===true;betting=p.betting===true;strict=p.strict===true;preserve=p.preserve!==false;}catch{}
},true);
function reason(url,target){
  if(!enabled)return "";
  const t=String(target||"_blank").toLowerCase();
  if(["_self","_top","_parent"].includes(t))return "";
  if(strict)return "strict";
  let absolute;try{absolute=new URL(url,location.href).href;}catch{}
  if(betting&&P?.betting(P.host(absolute)))return "betting";
  if(preserve)return "";
  if(navigator.userActivation?.isActive!==false||typeof url!=="string"&&!(url instanceof URL))return "";
  try{const u=new URL(url,location.href);return /^https?:$/.test(u.protocol)&&u.origin!==location.origin&&!/^(accounts|login|auth|sso|checkout|payments?)\./i.test(u.hostname)?"unsolicited":"";}catch{return "";}
}
function report(r){dispatchEvent(new CustomEvent("ab-pro-popup-blocked",{detail:r}));}
try{
 window.open=function(url,target,features){
   const r=reason(url,target);
   if(r){report(r);return null;}
   return Reflect.apply(original,this,arguments);
 };
}catch{}
function preventLink(e){
 if(!enabled||e.defaultPrevented)return;
 const a=e.target?.closest?.("a[href],area[href]");if(!a)return;
 // Only intercept clicks that explicitly create new browsing contexts.
 const target=a.getAttribute("target")||document.querySelector("base[target]")?.getAttribute("target")||"";
 if(!target||["_self","_top","_parent"].includes(target.toLowerCase()))return;
 const r=strict?"strict":betting&&P?.betting(P.host(a.href))?"betting":"";
 if(r){e.preventDefault();e.stopImmediatePropagation();report(r);}
}
addEventListener("click",preventLink,true);
addEventListener("auxclick",preventLink,true);
})();
