const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const root=path.join(__dirname,'../extension');
const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json'),'utf8'));
const script=(context,file)=>vm.runInContext(fs.readFileSync(path.join(root,file),'utf8'),context,{filename:file});
function isolated(){
  const messages=[],timers=new Map(),listeners=new Map();
  const doc={title:'Ordinary search results',body:{innerText:'Search results'},querySelector:()=>null,querySelectorAll:()=>[]};
  const settings={cosmetic:false,popups:true,betting:true,video:false,preserveLinks:true,selectors:[]};
  const ctx=vm.createContext({URL,document:doc,location:{href:'https://example.com/',hostname:'example.com',origin:'https://example.com'},setInterval:(fn,ms)=>timers.set(ms,fn),addEventListener:(name,fn)=>listeners.set(name,fn),dispatchEvent:()=>{},CustomEvent:class{constructor(type,init){this.type=type;this.detail=init.detail;}},chrome:{runtime:{sendMessage:async m=>{messages.push(m.type);return {settings,active:true,host:'example.com',list:[]};},onMessage:{addListener(){}}},storage:{onChanged:{addListener(){}}}}});
  ctx.window=ctx;ctx.top=ctx;
  return {ctx,messages,timers,doc,listeners};
}
const ready=()=>new Promise(resolve=>setImmediate(resolve));
function landing(m){
  m.doc.title='1xBet sports betting';
  m.doc.body.innerText='Welcome bonus and online casino';
  m.doc.querySelectorAll=()=>[{textContent:'Register'}];
}
test('manifest loads independent bundles in the two worlds; isolated landing check detects ads without errors',async()=>{
  const main=manifest.content_scripts.find(s=>s.world==='MAIN'),iso=manifest.content_scripts.find(s=>s.world==='ISOLATED');
  assert.ok(main&&iso);
  assert.ok(main.js.every(f=>!iso.js.includes(f)));
  const events=new Map();
  const mainContext=vm.createContext({URL,window:{open:()=> 'opened'},location:{href:'https://example.com/',origin:'https://example.com'},navigator:{userActivation:{isActive:true}},addEventListener:(name,fn)=>events.set(name,fn),dispatchEvent:()=>{},CustomEvent:class{}});
  for(const f of main.js)script(mainContext,f);
  events.get('ab-pro-popup-policy')({detail:JSON.stringify({on:true,betting:true,preserve:true})});
  assert.equal(mainContext.window.open('https://1xbet-mirror.example/','_blank'),null);
  assert.equal(mainContext.window.open('https://files.example/download','_blank'),'opened');
  const m=isolated();
  for(const f of iso.js)script(m.ctx,f);
  assert.equal(typeof m.ctx.AB_POPUP.landingBetting,'function');
  assert.equal(typeof m.ctx.AB_FIRST_PARTY.controller,'function');
  assert.ok(m.timers.has(300));
  await ready();
  assert.ok(m.messages.includes('policy'));
  await m.timers.get(1500)();
  assert.ok(!m.messages.includes('bettingLanding'));
  landing(m);
  await m.timers.get(1500)();
  assert.ok(m.messages.includes('bettingLanding'));
});
test('missing popup classifier does not crash content timer or report false positive',async()=>{
  const m=isolated();
  for(const f of ['model.js','hosts.js','engine.js','video.js','content.js'])script(m.ctx,f);
  await ready();
  landing(m);
  await m.timers.get(1500)();
  assert.ok(m.messages.includes('policy'));
  assert.ok(!m.messages.includes('bettingLanding'));
  m.timers.get(250)();
});
test('popup event reporting tolerates invalidated extension context',async()=>{
  const m=isolated();
  script(m.ctx,'content-bundle.js');
  await ready();
  m.ctx.chrome.runtime.sendMessage=()=>{throw Error('Extension context invalidated');};
  m.listeners.get('ab-pro-popup-blocked')({detail:'betting'});
  landing(m);
  await m.timers.get(1500)();
  await ready();
});
