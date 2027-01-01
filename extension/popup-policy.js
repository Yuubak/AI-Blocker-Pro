/* Selective classification: exact/high-confidence hostname, explicit redirect URL,
   and independently corroborated gambling landing-page signals. Never use generic
   words such as 'bet', 'casino' or 'download' on their own. */
(function(g){
"use strict";
const brands=/^(?:1x-?bet|1x-?bit|1x-?slots|1x-?games|mostbet|melbet|betwinner|22bet|parimatch|bet365|betway|dafabet|linebet|megapari|stakecasino|sportybet|betano|betsson)(?:[a-z0-9-]{0,30})$/i;
const brandText=/(?:^|[^a-z0-9])(?:1x[\s-]?bet|1x[\s-]?bit|1x[\s-]?slots|1x[\s-]?games|mostbet|melbet|betwinner|22bet|parimatch|bet365|betway|dafabet|linebet|megapari|stakecasino|sportybet|betano|betsson)(?:$|[^a-z0-9])/i;
const promoTerms=/\b(?:sports? betting|sportsbook|online casino|live betting|registration bonus|welcome bonus|betting odds|place (?:a |your )?bet|deposit bonus|betting site|betting platform)\b/i;
const editorial=/\b(?:review|news|article|report|scam|warning|analysis|how to block|regulation|lawsuit|explained)\b/i;
const actionText=/^(?:register(?: now)?|sign up(?: now)?|deposit(?: now)?|place (?:a |your )?bet|claim (?:your )?bonus|bet now|join now)$/i;
const exact=["stake.com","stake.us","bc.game","betfair.com","pinnacle.com"];
const redirectKeys=new Set(["url","u","redirect","redirect_url","redirect_uri","redir","target","dest","destination","landing","landing_url","link","to","out","clickurl","click_url","return_url","next"]);
function host(url,base){try{const u=new URL(url,base);return /^https?:$/.test(u.protocol)?u.hostname.toLowerCase().replace(/\.$/,""):"";}catch{return "";}}
function matches(h,entries){return !!h&&entries.some(d=>h===d||h.endsWith("."+d));}
function betting(h){if(!h)return false;return matches(h,exact)||h.split(".").slice(0,-1).some(x=>brands.test(x));}
function strict(source,settings){return settings.preserveLinks===false&&matches(source,settings.strictSources||[]);}
function destination(h,settings,popupHosts){if(!h)return null;if(matches(h,settings.popupDomains||[]))return settings.betting!==false&&betting(h)?"betting":"custom";if(betting(h))return settings.betting!==false?"betting":null;const labels=h.split(".");for(let i=0;i<labels.length-1;i++)if(popupHosts?.has(labels.slice(i).join(".")))return "listed";return null;}
function redirectTarget(url,depth=0){
 if(depth>3||typeof url!=="string"||url.length>10000)return false;
 let u;try{u=new URL(url);if(!/^https?:$/.test(u.protocol))return false;}catch{return false;}
 if(betting(u.hostname.toLowerCase().replace(/\.$/,"")))return true;
 let examined=0;
 for(const [key,raw] of u.searchParams){
  if(++examined>100)break;if(!redirectKeys.has(key.toLowerCase()))continue;
  let value=raw.trim();for(let i=0;i<2;i++){if(/^https?:\/\//i.test(value))break;try{let x=decodeURIComponent(value);if(x===value)break;value=x;}catch{break;}}
  if(/^https?:\/\//i.test(value)&&redirectTarget(value,depth+1))return true;
 }
 return false;
}
function urlReason(url,settings,popupHosts){
 const h=host(url);
 if(!h)return null;
 const direct=destination(h,settings,popupHosts);if(direct)return direct;
 if(settings.betting!==false&&redirectTarget(url))return "betting";
 return null;
}
// Avoid closing editorial pages that merely discuss gambling brands.
function titleBetting(title){const t=String(title||"").slice(0,260).trim();return brandText.test(t)&&promoTerms.test(t)&&!editorial.test(t);}
function landingBetting({title="",siteName="",heading="",body="",actions=[]}={}){
 const banner=[title,siteName,heading].join(" ").slice(0,650);
 if(editorial.test(banner)||!brandText.test(banner))return false;
 const gambling=promoTerms.test(banner+" "+String(body).slice(0,4000));
 const actionCount=new Set(actions.map(x=>String(x||"").trim().toLowerCase()).filter(x=>actionText.test(x))).size;
 return gambling&&actionCount>=1&&(brandText.test(siteName)||titleBetting(title)||actionCount>=2);
}
g.AB_POPUP={host,matches,betting,strict,destination,redirectTarget,urlReason,titleBetting,landingBetting,brandInText:t=>brandText.test(String(t||""))};if(typeof module!=="undefined")module.exports=g.AB_POPUP;
})(globalThis);
