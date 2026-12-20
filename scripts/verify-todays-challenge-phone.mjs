import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

const games = [
  ["find_leader", "ELIMINATE"],
  ["wavelength", "LOCK GUESS & REVEAL NEXT CLUE"],
  ["blind_resume", "PICK A"],
  ["blind_rank_5", "PLACE HERE"],
  ["keep_4_cut_4", "KEEP IS FULL — THIS FIGHTER MUST BE CUT"],
];

function chromePath() {
  return [
    process.env.OCTAGON_CHROME_PATH,
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean).find((candidate) => existsSync(candidate)) ?? null;
}

async function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close((error) => error ? reject(error) : resolve(port));
    });
  });
}

async function waitForHttp(url, attempts = 120) {
  let lastError;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (response.ok) return response;
      lastError = new Error(`${url} returned HTTP ${response.status}`);
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw lastError ?? new Error(`${url} did not become ready.`);
}

async function waitForJson(url, attempts = 120) {
  const response = await waitForHttp(url, attempts);
  return response.json();
}

async function terminate(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const signal = (name) => {
    try {
      if (process.platform !== "win32" && child.pid) process.kill(-child.pid, name);
      else child.kill(name);
    } catch (error) {
      if (error?.code !== "ESRCH") throw error;
    }
  };
  signal("SIGTERM");
  await Promise.race([
    new Promise((resolve) => child.once("exit", resolve)),
    new Promise((resolve) => setTimeout(resolve, 1_500)),
  ]);
  if (child.exitCode === null && child.signalCode === null) signal("SIGKILL");
}

class CdpClient {
  constructor(url) {
    this.socket = new WebSocket(url);
    this.nextId = 1;
    this.pending = new Map();
  }

  async open() {
    if (this.socket.readyState !== WebSocket.OPEN) {
      await new Promise((resolve, reject) => {
        this.socket.addEventListener("open", resolve, { once: true });
        this.socket.addEventListener("error", reject, { once: true });
      });
    }
    this.socket.addEventListener("message", (event) => {
      const message = JSON.parse(String(event.data));
      if (!message.id) return;
      const pending = this.pending.get(message.id);
      if (!pending) return;
      this.pending.delete(message.id);
      if (message.error) pending.reject(new Error(message.error.message));
      else pending.resolve(message.result);
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }

  close() {
    try {
      this.socket.close();
    } catch {
      // The browser process may already have closed the debug socket.
    }
  }
}

async function waitForFixture(client, expectedGame) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const evaluated = await client.send("Runtime.evaluate", {
      expression: `(() => {
        const page = document.querySelector('[data-game="${expectedGame}"]');
        return page ? {
          ready: true,
          game: page.getAttribute('data-game') ?? '',
          viewportWidth: window.innerWidth,
          documentWidth: document.documentElement.scrollWidth,
          bodyWidth: document.body.scrollWidth,
          text: document.body.innerText,
        } : { ready: false };
      })()`,
      returnByValue: true,
    });
    const value = evaluated?.result?.value;
    if (value?.ready && value.game === expectedGame) return value;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`${expectedGame} did not render its official fixture.`);
}

const chrome = chromePath();
if (!chrome) throw new Error("Chrome is required for the Today’s Challenge 390x844 proof.");

const vitePort = await freePort();
const debugPort = await freePort();
const profileDir = mkdtempSync(join(tmpdir(), "octagon-today-phone-"));
const proofDir = process.env.RUNNER_TEMP
  ? join(process.env.RUNNER_TEMP, "todays-challenge-phone-proof")
  : join(tmpdir(), "todays-challenge-phone-proof");
mkdirSync(proofDir, { recursive: true });

let viteLog = "";
let browserLog = "";
const spawnOptions = { stdio: ["ignore", "pipe", "pipe"], detached: process.platform !== "win32" };
const vite = spawn(process.execPath, [
  "node_modules/vite/bin/vite.js",
  "--host", "127.0.0.1",
  "--port", String(vitePort),
  "--strictPort",
], spawnOptions);
vite.stdout.on("data", (chunk) => { viteLog += String(chunk); });
vite.stderr.on("data", (chunk) => { viteLog += String(chunk); });

const browser = spawn(chrome, [
  "--headless=new",
  "--no-sandbox",
  "--disable-dev-shm-usage",
  "--disable-gpu",
  "--remote-allow-origins=*",
  `--remote-debugging-port=${debugPort}`,
  `--user-data-dir=${profileDir}`,
  "--window-size=390,844",
  "about:blank",
], spawnOptions);
browser.stdout.on("data", (chunk) => { browserLog += String(chunk); });
browser.stderr.on("data", (chunk) => { browserLog += String(chunk); });

let client;
try {
  await waitForHttp(`http://127.0.0.1:${vitePort}/scripts/todays-challenge-phone/index.html`);
  const targets = await waitForJson(`http://127.0.0.1:${debugPort}/json/list`);
  const pageTarget = targets.find((target) => target.type === "page" && target.webSocketDebuggerUrl);
  if (!pageTarget) throw new Error("Chrome did not expose a debuggable page target.");

  client = new CdpClient(pageTarget.webSocketDebuggerUrl);
  await client.open();
  await client.send("Page.enable");
  await client.send("Runtime.enable");
  await client.send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
    screenWidth: 390,
    screenHeight: 844,
  });

  for (const [game, expectedText] of games) {
    await client.send("Page.navigate", {
      url: `http://127.0.0.1:${vitePort}/scripts/todays-challenge-phone/index.html?game=${game}`,
    });
    const result = await waitForFixture(client, game);
    if (result.viewportWidth !== 390) {
      throw new Error(`${game} rendered at ${result.viewportWidth}px instead of 390px.`);
    }
    if (result.documentWidth > 390 || result.bodyWidth > 390) {
      throw new Error(`${game} overflowed horizontally: document ${result.documentWidth}px, body ${result.bodyWidth}px.`);
    }
    if (!String(result.text).includes(expectedText)) {
      throw new Error(`${game} did not render its expected progressive control: ${expectedText}`);
    }
    if (String(result.text).includes("Future Fighter") || String(result.text).includes("Eighth Fighter")) {
      throw new Error(`${game} exposed a future hidden fighter.`);
    }

    const captured = await client.send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: true,
    });
    const screenshotPath = join(proofDir, `${game}-390x844.png`);
    writeFileSync(screenshotPath, Buffer.from(captured.data, "base64"));
    console.log(`PASS: ${game} rendered at 390x844 without horizontal overflow (${screenshotPath}).`);
  }
  // Real CROWNS component, including the long collector name that exposed iOS overflow.
  const evaluate = async (expression) => (await client.send("Runtime.evaluate", { expression, returnByValue: true })).result.value;
  const waitFor = async (expression) => {
    for (let attempt=0;attempt<120;attempt++) {
      if (await evaluate(expression)) return;
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    const state = await evaluate('({dialog:document.querySelector("dialog")?.outerHTML.slice(0,350),scale:visualViewport.scale,trace:window.__crownsTouchTrace})');
    throw new Error("CROWNS fixture condition timed out: "+expression+"; state "+JSON.stringify(state));
  };
  let previousTargetId = pageTarget.id;
  for (const width of [320,390,430]) {
    // A fresh renderer per phone prevents Chrome's emulated multi-touch state
    // (particularly pointer IDs from the pinch test) leaking across navigations.
    const { targetId } = await client.send("Target.createTarget",{url:"about:blank"});
    const previousClient = client;
    const currentTargets = await waitForJson(`http://127.0.0.1:${debugPort}/json/list`);
    const target = currentTargets.find(t=>t.id===targetId && t.webSocketDebuggerUrl);
    if(!target)throw new Error("Chrome did not expose the new CROWNS phone target");
    client = new CdpClient(target.webSocketDebuggerUrl);
    await client.open();
    await client.send("Page.enable");
    await client.send("Runtime.enable");
    await client.send("Target.closeTarget",{targetId:previousTargetId});
    previousClient.close();
    previousTargetId=targetId;
    await client.send("Page.bringToFront");
    await client.send("Emulation.setDeviceMetricsOverride",{width,height:844,deviceScaleFactor:1,mobile:true,screenWidth:width,screenHeight:844});
    await client.send("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:2});
    await client.send("Page.navigate",{url:`http://127.0.0.1:${vitePort}/scripts/crowns-viewer-phone/index.html?home=1&width=${width}`});
    await waitFor('Boolean(document.querySelector("[data-crowns-home-fixture]"))');
    await waitFor('document.querySelectorAll(".crowns-home-art-arrival").length===5 && Array.from(document.querySelectorAll(".crowns-home-display img")).every(i=>i.complete&&i.naturalWidth>0)');
    const homeProof=await evaluate('(()=>({width:innerWidth,doc:document.documentElement.scrollWidth,body:document.body.scrollWidth,scale:visualViewport.scale,slots:Array.from(document.querySelectorAll(".crowns-home-display img")).map(i=>({animation:getComputedStyle(i).animationName,delay:parseFloat(getComputedStyle(i).animationDelay),duration:parseFloat(getComputedStyle(i).animationDuration),pending:i.dataset.crownsPending,fit:getComputedStyle(i).objectFit,ratio:i.naturalWidth/i.naturalHeight})),daily:document.querySelector(".crowns-home-daily h3")?.textContent}))()');
    if(homeProof.width!==width || homeProof.doc>width || homeProof.body>width || Math.abs(homeProof.scale-1)>.01 || homeProof.slots.length!==5 || homeProof.slots.some((s,i)=>s.animation!=="crowns-home-slot-arrival" || s.duration!==1.35 || s.pending!=="false" || Math.abs(s.delay-(i===0?0:(i-1)*.18))>.001 || s.fit!=="contain" || Math.abs(s.ratio-(i===0||i===4?15/11:11/15))>.02) || homeProof.daily!=="Good Will Hunting") throw new Error("CROWNS home artwork/entrance/overflow: "+JSON.stringify(homeProof));
    const leadProof=await evaluate('(()=>{const a=document.querySelector(".crowns-home-lead .crowns-intro-hero"),b=document.querySelector(".crowns-home-lead .crowns-home-daily"),r=a?.getBoundingClientRect(),q=b?.getBoundingClientRect();return !!r&&!!q&&r.right<=q.left&&Math.abs(r.top-q.top)<1&&Math.abs(r.height-q.height)<1&&Math.abs(r.width-q.width)<1&&!a.querySelector("p,h1")&&!document.querySelector(".crowns-intro-explore")})()');
    if(!leadProof)throw new Error("CROWNS lead panels must be aligned side by side without redundant slogan or CTA");
    const homeTap=await evaluate('(()=>{const el=document.querySelector(".crowns-intro-family--classic button"),r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,hit:el.contains(document.elementFromPoint(x,y))}})()');
    if(!homeTap.hit) throw new Error("CROWNS homepage artwork is obstructed");
    await client.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:homeTap.x,y:homeTap.y,id:0}]});
    await new Promise(resolve=>setTimeout(resolve,70));
    await client.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await waitFor('document.querySelector("[data-crowns-home-fixture]")?.dataset.selectedCard==="1"');
    await new Promise(resolve=>setTimeout(resolve,1950));
    const homeShot=await client.send("Page.captureScreenshot",{format:"png",captureBeyondViewport:true});
    writeFileSync(join(proofDir,`crowns-home-${width}.png`),Buffer.from(homeShot.data,"base64"));
    const dailyTarget = await evaluate('(()=>{const b=document.querySelector(".crowns-home-daily-target"),p=b?.closest(".crowns-home-daily"),r=b?.getBoundingClientRect(),q=p?.getBoundingClientRect();return !!b&&!!p&&Math.abs(r.width-q.width)<3&&Math.abs(r.height-q.height)<3&&p.querySelectorAll("button").length===1})()');
    if(!dailyTarget)throw new Error("CROWNS daily card must use one full-panel button");
    await evaluate('document.querySelector(".crowns-home-daily-target").click()');
    const dailyOpening=await evaluate('(()=>{const d=document.querySelector(".crowns-daily-display"),h=d.querySelector(".crowns-home-display").getAnimations(),l=d.querySelector(".crowns-daily-display__lid").getAnimations();return {lift:h.some(a=>a.effect.getTiming().duration===650),lid:l.some(a=>a.effect.getTiming().duration===1300&&a.effect.getTiming().delay===650),selected:document.querySelector("[data-crowns-home-fixture]").dataset.selectedCard}})()');
    if(!dailyOpening.lift||!dailyOpening.lid||dailyOpening.selected!=="1")throw new Error("CROWNS daily case choreography: "+JSON.stringify(dailyOpening));
    await waitFor('document.querySelector("[data-crowns-home-fixture]")?.dataset.selectedCard!=="1"');
    await client.send("Page.navigate",{url:`http://127.0.0.1:${vitePort}/scripts/crowns-viewer-phone/index.html?vault=1&width=${width}`});
    await waitFor('document.querySelectorAll(".crowns-rushmore-arrival").length===4 && Array.from(document.querySelectorAll(".crowns-rushmore img")).every(i=>i.complete&&i.naturalWidth>0)');
    const vaultProof=await evaluate('(()=>({width:innerWidth,doc:document.documentElement.scrollWidth,body:document.body.scrollWidth,scale:visualViewport.scale,slots:Array.from(document.querySelectorAll(".crowns-rushmore img")).map(i=>({animation:getComputedStyle(i).animationName,delay:parseFloat(getComputedStyle(i).animationDelay),duration:parseFloat(getComputedStyle(i).animationDuration),pending:i.dataset.crownsPending,fit:getComputedStyle(i).objectFit})),finish:Array.from(document.querySelectorAll(".crowns-vault .crowns-case")).map(b=>b.dataset.finish)}))()');
    if(vaultProof.width!==width || vaultProof.doc>width || vaultProof.body>width || Math.abs(vaultProof.scale-1)>.01 || vaultProof.slots.length!==4 || vaultProof.slots.some((s,i)=>s.animation!=="crowns-home-slot-arrival"||s.duration!==1.35||s.pending!=="false"||Math.abs(s.delay-i*.18)>.001||s.fit!=="contain") || !vaultProof.finish.includes("unique") || !vaultProof.finish.includes("parallel")) throw new Error("CROWNS vault artwork/arrival/overflow: "+JSON.stringify(vaultProof));
    await new Promise(resolve=>setTimeout(resolve,1950));
    const favoritePoint=await evaluate('(()=>{const b=document.querySelector(".crowns-rushmore .crowns-focus-card[data-finish=unique]"),r=b.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
    await client.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{...favoritePoint,id:0}]});
    await new Promise(resolve=>setTimeout(resolve,70));
    await client.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await waitFor('document.querySelector("[data-crowns-vault-fixture]")?.dataset.selectedCopy==="2:10:1"');
    const vaultShot=await client.send("Page.captureScreenshot",{format:"png",captureBeyondViewport:true});
    writeFileSync(join(proofDir,`crowns-vault-${width}.png`),Buffer.from(vaultShot.data,"base64"));
    await client.send("Page.navigate",{url:`http://127.0.0.1:${vitePort}/scripts/crowns-viewer-phone/index.html?width=${width}`});
    await waitFor('Boolean(document.querySelector("[data-crowns-viewer-fixture]"))');
    await client.send("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:2});
    await evaluate('(()=>{window.__crownsTouchTrace=[];for(const type of ["pointerdown","pointermove","pointerup","pointercancel","touchstart","touchend","touchcancel","click"])document.addEventListener(type,e=>{window.__crownsTouchTrace.push([type,e.target.getAttribute?.("aria-label")||String(e.target.className||e.target.tagName)]);if(window.__crownsTouchTrace.length>30)window.__crownsTouchTrace.shift()},true);return true})()');
    const settle = (ms) => new Promise(resolve=>setTimeout(resolve,ms));
    const tap=async selector=>{
      await settle(350);
      const point=await evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(selector)}),r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,hit:el.contains(document.elementFromPoint(x,y))}})()`);
      if(!point.hit)throw new Error("CROWNS tap target obstructed: "+selector+" "+JSON.stringify(point));
      await client.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:point.x,y:point.y,id:0}]});
      await settle(70);
      await client.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    };
    const assertFits=async()=>{
      const result=await evaluate(`(()=>{const d=document.querySelector("dialog[open]"),r=d?.getBoundingClientRect(),s=d?.querySelector(".crowns-viewer__scroll");return {scale:visualViewport.scale,width:innerWidth,doc:document.documentElement.scrollWidth,body:document.body.scrollWidth,left:r?.left,right:r?.right,scroll:s?.hidden?0:s?.scrollWidth,client:s?.hidden?0:s?.clientWidth}})()`);
      if(Math.abs(result.scale-1)>0.01 || result.width!==width || result.doc>width || result.body>width || (result.left!=null && (result.left<-.5||result.right>width+.5)) || result.scroll>result.client+1) throw new Error("CROWNS overflow/zoom at "+width+": "+JSON.stringify(result));
    };
    await evaluate(`(()=>{
      window.__crownsSweeps=[];
      for (const type of ["animationstart","animationend"]) document.addEventListener(type,event=>{
        if (event.animationName==="crowns-metal-pass") window.__crownsSweeps.push([type,event.elapsedTime]);
      });
    })()`);
    await tap(".crowns-checklist-row__main");
    await waitFor('Boolean(document.querySelector("dialog[open]"))');
    await assertFits();
    await waitFor('document.querySelector("dialog")?.dataset.phase==="revealing"');
    const spotlight = await evaluate(`(()=>{
      const card=document.querySelector(".crowns-foil-card");
      const images=Array.from(card.querySelectorAll("img"));
      const entrance=card.getAnimations().find(a=>a.animationName==="crowns-card-entrance");
      return {loaded:images.every(i=>i.complete && i.naturalWidth>0),width:card.offsetWidth,
        duration:document.querySelector(".crowns-spotlight-actions").getAnimations()[0]?.effect.getComputedTiming().endTime,
        first:entrance?.effect.getKeyframes()[0].transform,skip:!!document.querySelector(".crowns-skip")};
    })()`);
    if(spotlight.duration!==2500 || !spotlight.loaded || !spotlight.skip || spotlight.width<width*.86 || !spotlight.first?.includes("rotateY(-186deg)"))throw new Error("CROWNS Spotlight must open back first with decoded faces: "+JSON.stringify(spotlight));
    const foil = await evaluate('(()=>{const card=document.querySelector(".crowns-foil-card");return {faces:card?.querySelectorAll("img").length,sheen:card?.querySelectorAll(".crowns-foil-card__sheen").length,ratio:card?.offsetWidth/card?.offsetHeight}})()');
    if(foil.faces!==2 || foil.sheen!==1 || Math.abs(foil.ratio-11/15)>.02) throw new Error("CROWNS 3D card faces/ratio: "+JSON.stringify(foil));
    const opening=await evaluate('(()=>{const card=document.querySelector(".crowns-foil-card"),stage=document.querySelector(".crowns-full-artwork__stage");return {entrance:card.classList.contains("crowns-foil-card--entering"),animation:getComputedStyle(card).animationName,ambient:!!stage.querySelector(".crowns-stage__ambient"),shadow:!!stage.querySelector(".crowns-stage__shadow"),holograms:card.querySelectorAll(".crowns-foil-card__hologram").length,glints:card.querySelectorAll(".crowns-foil-card__glint").length}})()');
    if(!opening.entrance || opening.animation!=="crowns-card-entrance" || !opening.ambient || !opening.shadow || opening.holograms!==2 || opening.glints!==2)throw new Error("CROWNS cinematic entrance/optical layers missing: "+JSON.stringify(opening));
    await waitFor('document.querySelector("dialog")?.dataset.phase==="ready"');
    await assertFits();
    const idleSpotlight=await evaluate(`(()=>{
      const card=document.querySelector(".crowns-foil-card");
      const glint=getComputedStyle(card.querySelector(".crowns-foil-card__face--front .crowns-foil-card__glint"));
      return {float:getComputedStyle(card).animationName,glint:glint.animationName,duration:glint.animationDuration,
        repeat:glint.animationIterationCount,sheen:!!card.querySelector(".crowns-foil-card__sheen"),events:window.__crownsSweeps};
    })()`);
    if(idleSpotlight.float!=="crowns-card-float" || idleSpotlight.glint!=="crowns-soft-glint" ||
       idleSpotlight.duration!=="5.8s" || idleSpotlight.repeat!=="infinite" || idleSpotlight.sheen ||
       JSON.stringify(idleSpotlight.events)!==JSON.stringify([["animationstart",0],["animationend",.98]]))
      throw new Error("CROWNS expected one opening pass and continuous soft lighting: "+JSON.stringify(idleSpotlight));
    const spotlightShot=await client.send("Page.captureScreenshot",{format:"png",captureBeyondViewport:false});
    writeFileSync(join(proofDir,`crowns-spotlight-${width}.png`),Buffer.from(spotlightShot.data,"base64"));
    await tap(".crowns-artwork-expand");
    await waitFor('Boolean(document.querySelector(".crowns-viewer--expanded"))');
    await assertFits();
    if(await evaluate('document.querySelector(".crowns-foil-card--entering")!==null'))throw new Error("CROWNS replayed the entrance on expansion");
    await waitFor('document.querySelector(".crowns-foil-card")?.classList.contains("crowns-foil-card--idle")');
    const idleFrame=await evaluate('(()=>{const card=document.querySelector(".crowns-foil-card"),a=card.getAnimations().find(a=>a.animationName==="crowns-card-float");return {time:a?.currentTime,translate:getComputedStyle(card).translate}})()');
    await settle(400);
    const idleLater=await evaluate('(()=>{const card=document.querySelector(".crowns-foil-card"),a=card.getAnimations().find(a=>a.animationName==="crowns-card-float");return {time:a?.currentTime,translate:getComputedStyle(card).translate}})()');
    if(!(idleLater.time>idleFrame.time) || idleLater.translate===idleFrame.translate)throw new Error("CROWNS idle animation did not move: "+JSON.stringify({idleFrame,idleLater}));
    const profile=await evaluate('(()=>{const stage=document.querySelector(".crowns-full-artwork__stage");return {theme:stage.dataset.experience,tier:stage.dataset.tier,accent:getComputedStyle(stage).getPropertyValue("--crowns-accent").trim(),settingsHidden:document.querySelector("#crowns-artwork-settings").hidden,signature:stage.querySelectorAll(".crowns-stage__signature span").length}})()');
    const expectedProfile=width===320?["classic","base","223 194 140"]:width===390?["lunar","signature","218 64 37"]:["dreamscape","one-of-one","124 98 245"];
    if(profile.theme!==expectedProfile[0] || profile.tier!==expectedProfile[1] || profile.accent!==expectedProfile[2] || !profile.settingsHidden || profile.signature!==3)throw new Error("CROWNS incorrect signature profile or default controls: "+JSON.stringify(profile));
    await tap('[aria-label="Artwork settings"]');
    await waitFor('!document.querySelector("#crowns-artwork-settings").hidden');
    await assertFits();
    const originalImages=await evaluate('Array.from(document.querySelectorAll(".crowns-foil-card img")).map(i=>i.getAttribute("src"))');
    await tap('[aria-label="Artwork effects"]');
    await waitFor('document.querySelector(".crowns-stage--plain")!==null');
    const plain=await evaluate('(()=>{const c=document.querySelector(".crowns-foil-card");return {animation:getComputedStyle(c).animationName,holo:getComputedStyle(c.querySelector(".crowns-foil-card__hologram")).display,images:Array.from(c.querySelectorAll("img")).map(i=>i.getAttribute("src")),saved:localStorage.getItem("crowns-artwork-effects")}})()');
    if(plain.animation!=="none" || plain.holo!=="none" || plain.saved!=="off" || JSON.stringify(plain.images)!==JSON.stringify(originalImages))throw new Error("CROWNS clean artwork preference failed: "+JSON.stringify(plain));
    await tap('[aria-label="Artwork effects"]');
    await waitFor('document.querySelector(".crowns-foil-card--idle")!==null');
    await tap(".crowns-full-artwork__sides button:nth-child(2)");
    await waitFor('document.querySelector(".crowns-full-artwork__sides button:nth-child(2)")?.getAttribute("aria-pressed")==="true"');
    const p=await evaluate('(()=>{const r=document.querySelector(".crowns-full-artwork__stage").getBoundingClientRect();return {x:r.left+r.width*.65,y:r.top+r.height*.5}})()');
    await settle(550);
    const stageHit=await evaluate(`document.elementFromPoint(${p.x},${p.y})?.closest(".crowns-full-artwork__stage")!==null`);
    if(!stageHit)throw new Error("CROWNS gesture stage obstructed");
    const startingAngle=await evaluate('parseFloat(document.querySelector(".crowns-foil-card").style.getPropertyValue("--crowns-rotate-y"))');
    const startingFoil=await evaluate('parseFloat(document.querySelector(".crowns-foil-card").style.getPropertyValue("--crowns-foil-angle"))');
    await client.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{...p,id:0}]});
    for (const dx of [20,50,100]) {
      await settle(40);
      await client.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:p.x-dx,y:p.y,id:0}]});
    }
    // Wait for the final coalesced pointer event before measuring sensitivity.
    await waitFor(`Math.abs(parseFloat(document.querySelector(".crowns-foil-card").style.getPropertyValue("--crowns-rotate-y")) - (${startingAngle})) > 50`);
    const duringDrag=await evaluate('(()=>{const card=document.querySelector(".crowns-foil-card");return {dragging:card?.classList.contains("crowns-foil-card--dragging"),angle:parseFloat(card?.style.getPropertyValue("--crowns-rotate-y"))}})()');
    if(!duringDrag.dragging || Math.abs(Math.abs(duringDrag.angle-startingAngle)-57.5)>2)throw new Error("CROWNS artwork failed to follow touch: "+JSON.stringify({duringDrag,trace:await evaluate("window.__crownsTouchTrace")}));
    const reactive=await evaluate('(()=>{const card=document.querySelector(".crowns-foil-card"),stage=document.querySelector(".crowns-full-artwork__stage");return {animation:getComputedStyle(card).animationName,foil:parseFloat(card.style.getPropertyValue("--crowns-foil-angle")),shadow:parseFloat(stage.style.getPropertyValue("--crowns-shadow-x"))}})()');
    if(reactive.animation!=="none" || Math.abs(reactive.foil-startingFoil)<10 || Math.abs(reactive.shadow)<5)throw new Error("CROWNS foil/shadow failed to react or idle interrupted touch: "+JSON.stringify(reactive));
    await client.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await waitFor('!document.querySelector(".crowns-foil-card--dragging")');
    const restingAngle=await evaluate('parseFloat(document.querySelector(".crowns-foil-card").style.getPropertyValue("--crowns-rotate-y"))');
    if(Math.abs(restingAngle-startingAngle)>1 || !await evaluate('document.querySelector(".crowns-full-artwork__sides button:nth-child(2)").getAttribute("aria-pressed")==="true"'))throw new Error("CROWNS small drag flipped or failed to settle");
    await client.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{...p,id:0}]});
    await settle(40);
    await client.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:p.x-190,y:p.y,id:0}]});
    await waitFor('document.querySelector(".crowns-full-artwork__sides button:first-child")?.getAttribute("aria-pressed")==="true"');
    await client.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await waitFor('!document.querySelector(".crowns-foil-card--dragging")');
    await tap('[aria-label="Reset card view"]');
    const center=await evaluate('(()=>{const r=document.querySelector(".crowns-full-artwork__stage").getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()');
    // Deliberate vertical drags still traverse full turns at half sensitivity.
    for(let turn=0;turn<3;turn++){
      await client.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{...center,id:0}]});
      await settle(40);
      await client.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{x:center.x,y:center.y-210,id:0}]});
      await settle(150);
      await client.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
      await waitFor('!document.querySelector(".crowns-foil-card--dragging")');
    }
    const pitch=await evaluate('parseFloat(document.querySelector(".crowns-foil-card").style.getPropertyValue("--crowns-rotate-x"))');
    if(pitch<360)throw new Error("CROWNS vertical spin was clamped: "+pitch);
    await tap('[aria-label="Reset card view"]');
    const pair=spread=>[{x:center.x-spread,y:center.y,id:1},{x:center.x+spread,y:center.y,id:2}];
    await client.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:pair(35)});
    await settle(60);
    await client.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:pair(85)});
    await settle(80);
    await client.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await waitFor('parseFloat(document.querySelector(".crowns-foil-card").style.getPropertyValue("--crowns-zoom"))>1.5');
    const zoomClean=await evaluate('document.querySelector(".crowns-stage--plain")!==null && getComputedStyle(document.querySelector(".crowns-foil-card__glint")).display==="none" && getComputedStyle(document.querySelector(".crowns-foil-card")).animationName==="none"');
    if(!zoomClean)throw new Error("CROWNS optical layers did not clear for detailed zoom");
    if(!await evaluate('getComputedStyle(document.querySelector(".crowns-stage__signature")).display==="none"'))throw new Error("CROWNS signature layer leaked into clean zoom");
    await assertFits();
    await tap('[aria-label="Reset card view"]');
    await waitFor('parseFloat(document.querySelector(".crowns-foil-card").style.getPropertyValue("--crowns-zoom"))===1');
    const edges=await evaluate('document.querySelectorAll(".crowns-foil-card__edge").length');
    if(edges!==4)throw new Error("CROWNS card thickness missing");
    await waitFor('document.querySelector(".crowns-foil-card--idle")!==null');
    if(width===390){
      await client.send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value:"reduce"}]});
      await waitFor('matchMedia("(prefers-reduced-motion: reduce)").matches && getComputedStyle(document.querySelector(".crowns-foil-card")).animationName==="none" && !document.querySelector(".crowns-foil-card__sheen") && getComputedStyle(document.querySelector(".crowns-foil-card__glint")).animationName==="none"');
      const reduced=await evaluate('getComputedStyle(document.querySelector(".crowns-stage__ambient")).animationName==="none" && getComputedStyle(document.querySelector(".crowns-stage__shadow")).animationName==="none"');
      if(!reduced || !await evaluate('Array.from(document.querySelectorAll(".crowns-stage__signature span")).every(s=>getComputedStyle(s).animationName==="none")'))throw new Error("CROWNS atmospheric animations ignored reduced motion");
      await client.send("Emulation.setEmulatedMedia",{features:[]});
      await waitFor('!matchMedia("(prefers-reduced-motion: reduce)").matches');
    }
    await assertFits();
    await tap('[aria-label="Artwork settings"]');
    await waitFor('document.querySelector("#crowns-artwork-settings").hidden');
    await tap('[aria-label="Enter immersive view"]');
    await waitFor('document.querySelector(".crowns-viewer__bar").hidden && document.querySelector(".crowns-signature-controls").hidden');
    await assertFits();
    const immersionPoint=await evaluate('(()=>{const r=document.querySelector(".crowns-full-artwork__stage").getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,id:0}})()');
    await client.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[immersionPoint]});
    await settle(50);
    await client.send("Input.dispatchTouchEvent",{type:"touchMove",touchPoints:[{...immersionPoint,x:immersionPoint.x+70}]});
    await settle(150);
    await client.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await waitFor('document.querySelector(".crowns-signature-controls").hidden');
    await tap('[aria-label="Show artwork controls"]');
    await waitFor('!document.querySelector(".crowns-signature-controls").hidden && !document.querySelector(".crowns-viewer__bar").hidden');
    await tap('[aria-label="Hide artwork controls"]');
    await waitFor('document.querySelector(".crowns-signature-controls").hidden');
    await tap('[aria-label="Show artwork controls"]');
    await waitFor('!document.querySelector(".crowns-signature-controls").hidden');
    await assertFits();
    const captured=await client.send("Page.captureScreenshot",{format:"png",captureBeyondViewport:false});
    writeFileSync(join(proofDir,`crowns-fullscreen-${width}.png`),Buffer.from(captured.data,"base64"));
    await tap('[aria-label="Back to card details"]');
    await waitFor('Boolean(document.querySelector("dialog[open]:not(.crowns-viewer--expanded)"))');
    await assertFits();
    await tap(".crowns-full-artwork__sides button:nth-child(2)");
    await waitFor('document.querySelector(".crowns-foil-card__face--back")?.getAttribute("aria-hidden")==="false"');
    const backTouchable=await evaluate('getComputedStyle(document.querySelector(".crowns-foil-card__face--back img")).pointerEvents==="auto"');
    if(!backTouchable)throw new Error("CROWNS Spotlight back image must receive native touch actions");
    await tap(".crowns-original-trigger");
    await waitFor('Boolean(document.querySelector(".crowns-viewer--original .crowns-original-image"))');
    await assertFits();
    const qrProof=await evaluate('(()=>{const i=document.querySelector(".crowns-original-image"),r=i.getBoundingClientRect(),cs=getComputedStyle(i);return {back:i.alt.endsWith("back original artwork"),hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===i,transform:cs.transform,pointer:cs.pointerEvents,externalLink:!!document.querySelector(".crowns-original-actions a[target=_blank]"),src:i.getAttribute("src"),callout:cs.webkitTouchCallout,actions:[...document.querySelectorAll(".crowns-original-actions .crowns-action")].map(a=>({height:a.getBoundingClientRect().height,top:a.getBoundingClientRect().top}))}})()');
    if(!qrProof.back||!qrProof.hit||qrProof.transform!=="none"||qrProof.pointer!=="auto"||qrProof.externalLink||!qrProof.src||qrProof.callout==="none"||qrProof.actions.some(a=>a.height>38||Math.abs(a.top-qrProof.actions[0].top)>2))throw new Error("CROWNS native original QR access: "+JSON.stringify(qrProof));
    await tap('[aria-label="Return to card viewer"]');
    await waitFor('!document.querySelector(".crowns-viewer--original")');
    if(!await evaluate('window.__crownsSweeps.length===2 && !document.querySelector(".crowns-foil-card__sheen")'))
      throw new Error("CROWNS replayed the opening shimmer during inspection");
    await tap('[aria-label="Close card details"]');
    await waitFor('!document.querySelector("dialog[open]")');
    await assertFits();
    await tap(".crowns-checklist-row__main");
    await waitFor('window.__crownsSweeps.length===4 && !document.querySelector(".crowns-foil-card__sheen")');
    await tap('[aria-label="Close card details"]');
    await waitFor('!document.querySelector("dialog[open]")');
    await assertFits();
    console.log(`PASS: CROWNS ${width}px one shimmer per open, continuous soft glint, details, full-screen artwork, cinematic entrance, living idle movement, catalog signature profile, settings and immersive taps, clean artwork toggle, reactive optics, flip button, damped return, 360° vertical rotation, clean pinch zoom, reset, back and close without page overflow or zoom.`);
  }
} catch (error) {
  throw new Error(`${error instanceof Error ? error.message : String(error)}\nVite:\n${viteLog}\nChrome:\n${browserLog}`);
} finally {
  client?.close();
  await Promise.all([terminate(browser), terminate(vite)]);
  rmSync(profileDir, { recursive: true, force: true });
}
