/* Fast exact CSS token matching, with validated complex selectors as a fallback. */
(function(g){
"use strict";
const SIMPLE=/^([.#])([A-Za-z_][A-Za-z0-9_-]*)$/;
const STRUCTURE="main,nav,header,footer,form,input,textarea,select,[role=main],[role=navigation],[contenteditable=true],a[download]";
function build(selectors,doc){
 const ids=new Set(),classes=new Set(),complex=[];
 for(const s of new Set(selectors||[])){
  if(typeof s!=="string")continue;
  const match=s.match(SIMPLE);
  if(match){(match[1]==="#"?ids:classes).add(match[2]);continue;}
  try{doc.querySelector(s);complex.push(s);}catch{}
 }
 const groups=[];for(let i=0;i<complex.length;i+=60)groups.push(complex.slice(i,i+60).join(","));
 const matches=el=>{
  if(el.id&&ids.has(el.id))return true;
  // classList provides exact, case-sensitive tokens, including SVG classes.
  for(const cls of el.classList||[])if(classes.has(cls))return true;
  for(const group of groups)try{if(el.matches(group))return true;}catch{}
  return false;
 };
 return {matches,size:ids.size+classes.size+complex.length,exact:ids.size+classes.size,complex:complex.length};
}
function protectsStructure(el){
 return !!(el.matches("html,body,main,nav,header,footer,form,input,textarea,select,button,video,audio,[role=main],[role=navigation],[role=search]")||
  el.closest("nav,[role=navigation],form,[contenteditable=true],[download],[role=search]")||
  el.querySelector(STRUCTURE)||el.querySelectorAll("article").length>1);
}
g.AB_COSMETIC_INDEX={build,protectsStructure,STRUCTURE};
if(typeof module!=="undefined")module.exports=g.AB_COSMETIC_INDEX;
})(globalThis);
