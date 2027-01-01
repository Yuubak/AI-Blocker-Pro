/* Local hybrid ad detector. Works without Chrome APIs; unit-testable. */
(function (g) {
  "use strict";
  const MODEL=g.AB_MODEL||{weights:{}};
  const labels=new Set(["ad","ads","advertisement","advertisements","sponsored","sponsored ad","sponsored content","sponsored results","sponsored result","sponsored links","ads by google","paid advertisement","paid promotion","promoted","promoted post","promoted content","paid partnership","ad choices","adchoices","विज्ञापन","प्रायोजित","प्रायोजित विज्ञापन","प्रायोजित सामग्री","Anzeige","Publicidad","Publicité","Gesponsert","Patrocinado","Sponsorisé"].map(x=>x.toLowerCase()));
  const HOSTS=g.AB_HOSTS||["doubleclick.net","googlesyndication.com","googleadservices.com","adservice.google.com","amazon-adsystem.com","adnxs.com","pubmatic.com","rubiconproject.com","criteo.com","criteo.net","openx.net","smartadserver.com","adsrvr.org","adform.net","adroll.com","adsafeprotected.com","widgets.outbrain.com","cdn.taboola.com","trc.taboola.com","mgid.com","popads.net","propellerads.com","adsterra.com","exoclick.com","serving-sys.com","teads.tv"];
  const MARKER=/(?:^|[\s_-])(?:ad|ads|advert|advertisement|advertisements|sponsored|adslot|adunit|adbanner|adcontainer|adwrapper|adserver|adsbygoogle|googlead|nativead)(?:$|[\s_-]|\d)/i;
  const SAFE_MARKER=/(?:^|[\s_-])(?:ad[\s_-]?(?:block|blocker|vice|min|dress|ult|vance|apter|vertising[\s_-]?(?:policy|info|guide)|settings)|advertis(?:ing|ement)[\s_-]?(?:policy|guide|info|article|preferences)|sponsor[\s_-]?(?:ship|list|logo)|no[\s_-]?ads)(?:$|[\s_-])/i;
  const PROMO=/\b(?:buy now|shop now|claim (?:your|now)|limited[ -]time|special offer|exclusive deal|get (?:a |your )?free quote|save \d+%|install now|paid partnership)\b/i;
  const DIMENSIONS=[[728,90],[970,250],[970,90],[300,250],[336,280],[300,600],[160,600],[120,600],[320,50],[320,100],[468,60],[250,250],[320,480],[300,50]];
  function normalized(s){return String(s||"").toLowerCase().replace(/\s+/g," ").replace(/^[\s·•|:–—-]+|[\s·•|:–—-]+$/g,"").trim();}
  function isLabel(s){return labels.has(normalized(s))||/^sponsored by [^.!?]{1,50}$/i.test(normalized(s))||/^paid partnership with [^.!?]{1,50}$/i.test(normalized(s));}
  function metadata(s){return String(s||"").replace(/([a-z])([A-Z])/g,"$1-$2").slice(0,900);}
  function hasMarker(s){s=metadata(s);return MARKER.test(s)&&!SAFE_MARKER.test(s);}
  function knownHost(value){try{let h=new URL(value).hostname.toLowerCase();return HOSTS.some(d=>h===d||h.endsWith("."+d));}catch{return false;}}
  function standardSize(w,h){return DIMENSIONS.some(([a,b])=>Math.abs(a-w)<=8&&Math.abs(b-h)<=8);}
  function lexical(text){
    const words=String(text||"").toLowerCase().match(/[\p{L}\p{M}\p{N}_]+/gu)||[];
    const features=new Set([...words,...words.slice(1).map((b,i)=>words[i]+" "+b)]);
    let sum=0,recognized=0;
    for(const t of features){if(Object.hasOwn(MODEL.weights,t)){sum+=MODEL.weights[t];recognized++;}}
    // Temper evidence from correlated words/bigrams. This is a score, not a calibrated probability.
    const score=recognized?Math.round(100/(1+Math.exp(-sum/Math.max(1,Math.sqrt(recognized))))):50;
    return {score,recognized};
  }
  function classify(f,s={}){
    const mode=s.mode||"balanced", native=s.native!==false, overlays=s.overlays!==false;
    const reasons=[];let score=0,category="display",strong=false;
    const marker=hasMarker(f.metadata), known=!!f.knownDomain, explicit=!!f.explicitAd, label=!!f.label;
    const isPromo=PROMO.test(f.text||""),size=standardSize(f.width||0,f.height||0);
    const ml=s.ml===false?{score:50,recognized:0}:lexical(f.text);
    if(f.protected||f.tooLarge)return {hide:false,score:0,category,reasons:["Protected page structure"],mlScore:ml.score};
    if(known){score+=100;strong=true;reasons.push("Known advertising endpoint");category=f.media?"video":"display";}
    if(explicit){score+=100;strong=true;reasons.push("Explicit advertising slot");if(f.nativeSlot)category="native";}
    if(marker){score+=55;reasons.push("Advertising element identifier");}
    if(label&&native){score+=85;strong=true;reasons.push("Explicit sponsored label");category="native";}
    if(size){score+=18;reasons.push("Common ad dimensions");}
    if(isPromo){score+=16;reasons.push("Promotional language");}
    if(ml.score>=75&&ml.recognized>=2){score+=Math.round((ml.score-50)*.4);reasons.push("Local ML text evidence");}
    if(f.overlay&&overlays&&(marker||label||explicit||known)){score+=14;category="overlay";reasons.push("Advertising overlay");}
    if(f.media&&(marker||known||explicit)){category="video";}
    if(!overlays&&f.overlay)return {hide:false,score:Math.min(100,score),category:"overlay",reasons,mlScore:ml.score};
    if(!native&&(f.nativeSlot||label&&!explicit&&!marker)&&!known)return {hide:false,score:Math.min(100,score),category:"native",reasons,mlScore:ml.score};
    // A common size or commercial wording is NEVER sufficient by itself.
    const corroborated=marker&&(size||isPromo||ml.score>=75||f.media||f.overlay||f.emptySlot);
    const strictCandidate=mode==="strict"&&f.card&&size&&isPromo&&ml.score>=83&&ml.recognized>=3;
    const hide=strong||(corroborated&&score>=(mode==="strict"?65:72))||strictCandidate;
    if(strictCandidate){category="native";reasons.push("Strict mode: multiple independent cues");}
    return {hide,score:Math.min(100,score),category,reasons,mlScore:ml.score};
  }
  g.AB_ENGINE={isLabel,hasMarker,knownHost,standardSize,lexical,classify,PROMO};
  if(typeof module!=="undefined")module.exports=g.AB_ENGINE;
})(globalThis);
