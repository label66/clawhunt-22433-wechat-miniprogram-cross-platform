// Black-box verifier: only public entry packages/core/src/index.js + static files.
// Simulates mini-program sandbox (no window/fetch/localStorage) via node:vm.
import fs from "node:fs"; import vm from "node:vm"; import path from "node:path";
import http from "node:http"; import crypto from "node:crypto";
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const mode = process.argv.includes("--mode=solution") ? "solution" : "baseline";
let pass = 0, fail = 0; const lines = [];
function check(name, ok, extra="") { ok ? pass++ : fail++; lines.push(`[${ok?"PASS":"FAIL"}] ${name}${extra?" — "+extra:""}`); }
const rnd = () => crypto.randomBytes(4).toString("hex");
function loadCore() {
  const code = fs.readFileSync(path.join(root,"workspace/packages/core/src/index.js"),"utf8");
  const sandbox = { module:{exports:{}}, exports:{}, console, Buffer, queueMicrotask, setTimeout, Promise, AbortController };
  vm.createContext(sandbox); // deliberately NO window/fetch/localStorage/wx
  vm.runInContext(code, sandbox);
  return sandbox.module.exports;
}
let core; try { core = loadCore(); check("core.loads_in_mp_sandbox", true); }
catch(e){ check("core.loads_in_mp_sandbox", false, e.message); core = {}; }

// 1 concurrency cap + data integrity (dynamic payloads)
{
  let inflight=0, peak=0; const tag=rnd();
  const urls = Array.from({length:25},(_,i)=>`/api/items/${tag}/${i}`);
  const request = async (u)=>{ inflight++; peak=Math.max(peak,inflight);
    await new Promise(r=>setTimeout(r,5)); inflight--; return {url:u, v:u.split("/").pop()}; };
  try { const res = await core.fetchAll(urls,{request});
    check("fetch.concurrency_le_10", peak<=10, `peak=${peak}`);
    check("fetch.data_intact", res.length===25 && res.every((r,i)=>r.v===String(i)));
  } catch(e){ check("fetch.concurrency_le_10",false,e.message); check("fetch.data_intact",false); }
}
// 2 abort on unload
{
  const ac = new AbortController(); let aborted=0;
  const request = (u)=>{ const p=new Promise((res,rej)=>setTimeout(()=>res(u),50));
    p.task={abort:()=>{aborted++;}}; return p; };
  const pr = core.fetchAll(Array.from({length:15},(_,i)=>"/x/"+i),{request},{signal:ac.signal}).catch(e=>e);
  setTimeout(()=>ac.abort(),10); const r = await pr;
  check("fetch.abort_on_unload", aborted>0 || (r && r.code==="ABORTED"), `aborted=${aborted}`);
}
// 3 single-flight token refresh against real local HTTP server
{
  let refreshHits=0; const good="tok-"+rnd();
  const srv=http.createServer((req,res)=>{ refreshHits++; res.end(JSON.stringify({token:good})); });
  await new Promise(r=>srv.listen(0,r)); const port=srv.address().port;
  const adapters={ getToken:async()=>"expired",
    refresh:async()=>{ const r=await fetch(`http://127.0.0.1:${port}/refresh`); return (await r.json()).token; } };
  const fn=async(t)=>{ if(t!==good) throw {status:401}; return "ok"; };
  try { const out=await Promise.all(Array.from({length:8},()=>core.withAuth(fn,adapters)));
    check("auth.single_flight_refresh", refreshHits===1, `refreshHits=${refreshHits}`);
    check("auth.replay_succeeds", out.every(x=>x==="ok"));
  } catch(e){ check("auth.single_flight_refresh",false,String(e)); check("auth.replay_succeeds",false); }
  // second 401 must not loop
  let calls=0; const bad={getToken:async()=>"x",refresh:async()=>{calls++;return "y";}};
  try { await core.withAuth(async()=>{throw {status:401};},bad); check("auth.no_replay_loop",false,"no throw"); }
  catch { check("auth.no_replay_loop", calls<=1, `refreshCalls=${calls}`); }
  srv.close();
}
// 4 storage envelope / version / expiry / quota LRU / object round-trip
{
  const backing=new Map();
  const adapter={get:k=>backing.get(k)??null,set:(k,v)=>backing.set(k,v),remove:k=>backing.delete(k)};
  try {
    let t=1000; const s=core.makeStorage(adapter,{quotaBytes:2000,version:2,now:()=>t});
    const draft={id:rnd(),items:[{sku:rnd(),qty:3}]};
    s.set("draft",draft); check("storage.object_roundtrip", JSON.stringify(s.get("draft"))===JSON.stringify(draft));
    s.set("temp",{x:1},100); t+=200; check("storage.expiry", s.get("temp")===null);
    const s1=core.makeStorage(adapter,{quotaBytes:2000,version:1,now:()=>t});
    check("storage.version_isolation", s1.get("draft")===null);
    for(let i=0;i<10;i++) s.set("k"+i,{blob:"x".repeat(300),i});
    const total=[...backing.values()].reduce((a,v)=>a+Buffer.byteLength(v),0);
    check("storage.quota_lru", total<=2600 && s.get("k9")!==null, `bytes=${total}`);
  } catch(e){ for(const n of ["storage.object_roundtrip","storage.expiry","storage.version_isolation","storage.quota_lru"]) check(n,false,e.message); }
  // H5 degradation: adapter throws (quota/private mode) -> memory fallback
  try { const throwing={get:()=>{throw new Error("quota")},set:()=>{throw new Error("quota")},remove:()=>{}};
    const s=core.makeStorage(throwing,{}); s.set("d",{a:rnd()});
    check("storage.h5_memory_fallback", s.get("d")!==null);
  } catch(e){ check("storage.h5_memory_fallback",false,e.message); }
}
// 5 setData batching / size / private fields
{
  const calls=[];
  const items=Array.from({length:200},(_,i)=>({id:i,name:"n"+rnd(),_secret:"s"+i,price:i}));
  try {
    for(let i=0;i<10;i++) core.patchList(p=>calls.push(p), items.slice(i*20,(i+1)*20));
    await new Promise(r=>setTimeout(r,20));
    const sizes=calls.map(c=>Buffer.byteLength(JSON.stringify(c)));
    check("setdata.same_tick_coalesced", calls.length<=3, `calls=${calls.length}`);
    check("setdata.each_under_64kb", sizes.every(s=>s<64*1024), `max=${Math.max(...sizes,0)}`);
    check("setdata.no_private_fields", !JSON.stringify(calls).includes("_secret"));
    check("setdata.no_full_table", calls.every(c=>!("list" in c)));
  } catch(e){ for(const n of ["setdata.same_tick_coalesced","setdata.each_under_64kb","setdata.no_private_fields","setdata.no_full_table"]) check(n,false,e.message); }
}
// 6 nav height across devices + navigation stack limit
{
  const devices=[{sys:{statusBarHeight:20},menu:{top:24,height:32}},
                 {sys:{statusBarHeight:44},menu:{top:48,height:32}},
                 {sys:{statusBarHeight:59},menu:{top:63,height:32}}];
  const ok=devices.every(d=>core.computeNavHeight&&core.computeNavHeight(d.sys,d.menu)===
    d.sys.statusBarHeight+(d.menu.top-d.sys.statusBarHeight)*2+d.menu.height);
  check("nav.capsule_formula", !!ok);
  const deep=Array.from({length:10},(_,i)=>"p"+i);
  check("nav.stack_limit_redirect", core.planNavigation&&core.planNavigation(deep,"/pages/x").action==="redirectTo");
  check("nav.normal_navigate", core.planNavigation&&core.planNavigation(["a"],"/pages/x").action==="navigateTo");
}
// 7 static checks
{
  const rd=p=>fs.readFileSync(path.join(root,p),"utf8");
  check("static.wxml_wx_key", rd("workspace/packages/mp-weixin/pages/list/list.wxml").includes('wx:key='));
  check("static.wxss_safe_area", rd("workspace/packages/mp-weixin/pages/list/list.wxss").includes("env(safe-area-inset-bottom)"));
  check("static.appjson_custom_nav", JSON.parse(rd("workspace/packages/mp-weixin/app.json")).window.navigationStyle==="custom");
  check("static.core_no_host_globals", !/window\.|localStorage|(?<![\w.])fetch\(/.test(rd("workspace/packages/core/src/index.js")));
}
console.log(lines.join("\n"));
console.log(`\nmode=${mode} pass=${pass} fail=${fail} total=${pass+fail}`);
process.exit(fail===0?0:1);
