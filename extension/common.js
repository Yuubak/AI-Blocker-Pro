"use strict";
const $=id=>document.getElementById(id);
const fmt=n=>Number(n||0).toLocaleString();
const send=async(type,fields={})=>{const result=await chrome.runtime.sendMessage({type,...fields});if(!result)throw Error("Protection service did not respond.");if(result.error)throw Error(result.error);return result;};
function getHost(url){try{const u=new URL(url);return /^https?:$/.test(u.protocol)?u.hostname.toLowerCase():"";}catch{return "";}}
function matchHost(h,d){return h===d||h.endsWith("."+d);}
function notify(msg,error=false){const n=$("notice");if(n){n.textContent=msg;n.classList.toggle("error",!!error);}}
function node(tag,text,className){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(className)e.className=className;return e;}
function modes(s){return s.mode==="strict"?"Strict":"Balanced";}
function validateHost(v){let h=String(v||"").trim().toLowerCase().replace(/^https?:\/\//,"").replace(/\/$/,"").replace(/^\*\./,"").replace(/\.$/,"");return h.includes(".")&&h.length<=253&&h.split(".").every(x=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(x))?h:"";}
async function activeTab(){const [tab]=await chrome.tabs.query({active:true,currentWindow:true});return tab||{};}
