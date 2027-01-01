const assert=require("node:assert/strict"),{test}=require("node:test");
require("../extension/model.js");require("../extension/hosts.js");const e=require("../extension/engine.js");
const def={mode:"balanced",native:true,overlays:true,ml:true};
const base={metadata:"",text:"",width:300,height:250,card:false};
const cases=[
 ["explicit display slot", {explicitAd:true},true,"display"],
 ["known ad iframe",{knownDomain:true,media:true},true,"video"],
 ["native label",{label:true,card:true},true,"native"],
 ["sponsored slot",{explicitAd:true,nativeSlot:true},true,"native"],
 ["marked banner and standard size",{metadata:"ad-banner"},true,"display"],
 ["generic promotion is insufficient",{text:"Limited time offer shop now"},false],
 ["common-size regular image",{metadata:"article-photo",text:"News photo"},false],
 ["regular shopping products",{metadata:"product-card",text:"Buy now and save 50 percent",card:true},false],
 ["advertising policy",{metadata:"advertising-policy",text:"Advertisement policy"},false],
 ["advice column",{metadata:"advice-card",text:"Advice on ads"},false],
 ["video player",{metadata:"video-player",text:"Watch the full video",media:true},false],
 ["unmarked popover",{overlay:true,text:"Subscribe to newsletter"},false],
 ["marked overlay",{metadata:"ad-overlay",overlay:true,text:"Exclusive deal"},true,"overlay"],
 ["explicit large overlay",{explicitAd:true,overlay:true},true,"overlay"],
 ["main content guard",{explicitAd:true,protected:true},false],
 ["oversized generic parent",{metadata:"ad-wrapper",tooLarge:true},false],
 ["marker without corroboration",{metadata:"ad-slot",width:400,height:425,text:"Regular content"},false],
 ["ambiguous size only",{metadata:"card"},false]
];
for(const [name,f,hide,category] of cases)test(name,()=>{const r=e.classify({...base,...f},def);assert.equal(r.hide,hide,JSON.stringify(r));if(category)assert.equal(r.category,category);});
test("sponsored switch",()=>assert.equal(e.classify({...base,explicitAd:true,nativeSlot:true},{...def,native:false}).hide,false));
test("overlay switch",()=>assert.equal(e.classify({...base,explicitAd:true,overlay:true},{...def,overlays:false}).hide,false));
test("exact language labels",()=>{for(const label of ["Advertisement","• Sponsored","प्रायोजित","विज्ञापन","Publicidad","Sponsored by Acme"])assert.ok(e.isLabel(label));for(const label of ["How to recognize sponsored content","Advertisement policy","Buy now"])assert.ok(!e.isLabel(label));});
test("subdomain boundary",()=>{assert.ok(e.knownHost("https://a.doubleclick.net/x"));assert.ok(!e.knownHost("https://doubleclick.net.evil.example/x"));assert.ok(!e.knownHost("https://notdoubleclick.net/x"));});
test("all ad domains compiled",()=>{for(const h of globalThis.AB_HOSTS)assert.ok(e.knownHost("https://"+h+"/x"));});
test("ML score separates representative phrases",()=>{const a=e.lexical("Sponsored paid advertisement limited time offer");const b=e.lexical("Latest sports news and university information");assert.ok(a.score>b.score);assert.ok(a.recognized>0);assert.equal(e.lexical("xyzzy").score,50);});
test("ML score stays bounded",()=>{for(const t of ["a","",'Sponsored '.repeat(1000),"Article about advertising"])assert.ok(e.lexical(t).score>=0&&e.lexical(t).score<=100);});
