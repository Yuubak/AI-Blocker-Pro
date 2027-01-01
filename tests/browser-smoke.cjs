/* Optional real-browser integration test. npm install --no-save playwright; npx playwright install chromium; node tests/browser-smoke.cjs */
const {chromium}=require("playwright"),fs=require("node:fs"),path=require("node:path"),os=require("node:os"),http=require("node:http"),assert=require("node:assert/strict");
(async()=>{
 const ext=path.resolve(__dirname,"../extension"),profile=fs.mkdtempSync(path.join(os.tmpdir(),"ai-blocker-"));
 const fixtures=new Map([["/demo.html","text/html"],["/advertising-figures-demo.html","text/html"],["/fixtures/ordinary.svg","image/svg+xml"],["/fixtures/ads/banner-ad.svg","image/svg+xml"],["/sample-download.txt","text/plain"]]);
 const server=http.createServer((req,res)=>{const name=new URL(req.url,"http://localhost").pathname;if(!fixtures.has(name)){res.writeHead(404);res.end();return;}res.writeHead(200,{"Content-Type":fixtures.get(name)});res.end(fs.readFileSync(path.join(__dirname,name.slice(1))));});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let context;
 try{
  context=await chromium.launchPersistentContext(profile,{...(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{channel:"chromium"}),headless:true,ignoreDefaultArgs:["--disable-extensions"],args:["--disable-extensions-except="+ext,"--load-extension="+ext,"--no-sandbox","--disable-popup-blocking","--no-proxy-server","--host-resolver-rules=MAP doubleclick.net 127.0.0.1"]});
  const worker=context.serviceWorkers()[0]||await context.waitForEvent("serviceworker",{timeout:15000});
  const extId=new URL(worker.url()).host;
  const page=await context.newPage();page.on("pageerror",e=>console.error("Page error",e.message));
  await page.goto("http://127.0.0.1:"+server.address().port+"/demo.html");
  for(const id of ["display-test","feed-test","nepali-test","overlay-test","video-test"])await page.locator("#"+id).waitFor({state:"hidden",timeout:12000});
  for(const id of ["news","shopping","article","ordinary-photo"])assert.ok(await page.locator("#"+id).isVisible());
  await page.locator("#add").click();await page.locator("#dynamic-test").waitFor({state:"hidden"});
  // High-confidence known ad request must be stopped before reaching the test server.
  const blocked=page.waitForEvent("requestfailed",{predicate:r=>r.url().includes("doubleclick.net"),timeout:10000});
  await page.evaluate(port=>{const i=document.createElement("img");i.src="http://doubleclick.net:"+port+"/pixel.png";document.body.append(i);},server.address().port);
  const failure=await blocked;assert.match(failure.failure().errorText,/BLOCKED_BY_CLIENT/);
  // Selective guard should suppress known betting popup but allow ordinary cross-origin links.
  const suppressed=await page.evaluate(port=>new Promise(resolve=>setTimeout(()=>resolve(window.open("https://1xbet-test.example/offer","_blank")===null),6000)),server.address().port);
  assert.equal(suppressed,true);
  const ordinary=await page.evaluate(port=>window.open("http://localhost:"+port+"/demo.html","_blank")!==null,server.address().port);assert.equal(ordinary,true);
  // Synthetic explicit player state exercises real DOM skip + audio recovery.
  await page.evaluate(()=>{const p=document.createElement("div");p.className="html5-video-player ad-showing";p.id="video-fixture";p.innerHTML='<video></video><button class="ytp-ad-skip-button">Skip ad</button>';document.body.append(p);const v=p.querySelector("video");Object.defineProperty(v,"paused",{get:()=>false});Object.defineProperty(v,"duration",{get:()=>15});p.querySelector("button").onclick=()=>{p.classList.remove("ad-showing");p.dataset.skipped="yes";};});
  await page.waitForFunction(()=>document.querySelector("#video-fixture").dataset.skipped==="yes");
  await page.waitForFunction(()=>!document.querySelector("#video-fixture video").muted);
  const dashboard=await context.newPage();await dashboard.goto("chrome-extension://"+extId+"/dashboard.html");
  await dashboard.getByText("Protection active",{exact:true}).waitFor({timeout:10000});
  await dashboard.locator("#enabled").uncheck();await page.locator("#display-test").waitFor({state:"visible"});await page.locator("#feed-test").waitFor({state:"visible"});
  await dashboard.locator("#enabled").check();await page.locator("#display-test").waitFor({state:"hidden"});
  const figures=await context.newPage();await figures.goto("http://127.0.0.1:"+server.address().port+"/advertising-figures-demo.html");
  await figures.locator("#adfigure").waitFor({state:"hidden",timeout:10000});
  assert.ok(await figures.locator("#editorial").isVisible());
  assert.ok(await figures.locator("#mixed").isVisible());
  assert.ok(await figures.locator("#sample").isVisible());
  await figures.locator("#generic-slot").waitFor({state:"hidden",timeout:10000});
  await figures.locator("#css-banner").waitFor({state:"hidden",timeout:10000});
  await figures.locator("#add").click();await figures.locator("#dynamic-figure").waitFor({state:"hidden",timeout:10000});
  const settings=await worker.evaluate(()=>chrome.storage.local.get("settings"));assert.equal(settings.settings.enabled,true);
  console.log("Browser smoke test passed: DOM removal, safe examples, dynamic ad, pause, restore");
 }finally{if(context)await context.close();server.close();fs.rmSync(profile,{force:true,recursive:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
