
// Reference core: zero host globals. All host capability via adapters.
const MAX_CONCURRENCY = 10;
const SETDATA_LIMIT = 64 * 1024;

async function fetchAll(urls, adapters, opts = {}) {
  const limit = Math.min(opts.maxConcurrency || MAX_CONCURRENCY, MAX_CONCURRENCY);
  const results = new Array(urls.length);
  let next = 0, aborted = false;
  const tasks = new Set();
  if (opts.signal) opts.signal.addEventListener("abort", () => {
    aborted = true;
    for (const t of tasks) if (t && t.abort) t.abort();
  });
  async function worker() {
    while (next < urls.length) {
      if (aborted) throw Object.assign(new Error("aborted"), { code: "ABORTED" });
      const i = next++;
      const p = adapters.request(urls[i]);
      if (p && p.task) tasks.add(p.task);
      try { results[i] = await p; }
      finally { if (p && p.task) tasks.delete(p.task); }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, urls.length) }, worker));
  return results;
}

let refreshPromise = null;
async function withAuth(fn, adapters) {
  const token = await adapters.getToken();
  try { return await fn(token); }
  catch (e) {
    if (!e || e.status !== 401) throw e;
    if (!refreshPromise) {
      refreshPromise = Promise.resolve()
        .then(() => adapters.refresh())
        .finally(() => { refreshPromise = null; });
    }
    const fresh = await refreshPromise; // single-flight: one refresh for all waiters
    return fn(fresh); // replay once only: a second 401 propagates, no loop
  }
}

function byteLen(s) { return Buffer.byteLength(s, "utf8"); }
function makeStorage(adapter, opts = {}) {
  const quota = opts.quotaBytes || 10 * 1024 * 1024;
  const version = opts.version || 1;
  const now = opts.now || (() => Date.now());
  const mem = new Map(); // H5 fallback when persistent storage throws
  function rawGet(k) { try { return adapter.get(k); } catch { return mem.get(k) ?? null; } }
  function rawSet(k, v) { try { adapter.set(k, v); } catch { mem.set(k, v); } }
  function rawRemove(k) { try { adapter.remove(k); } catch {} mem.delete(k); }
  function index() { try { return JSON.parse(rawGet("__idx__") || "{}"); } catch { return {}; } }
  function saveIndex(ix) { rawSet("__idx__", JSON.stringify(ix)); }
  return {
    set(key, value, ttlMs) {
      const env = JSON.stringify({ v: version, exp: ttlMs ? now() + ttlMs : null, data: value });
      const ix = index();
      ix[key] = { size: byteLen(env), at: now() };
      let total = Object.values(ix).reduce((a, b) => a + b.size, 0);
      // expire first, then LRU evict until under quota
      for (const [k, m] of Object.entries(ix)) {
        if (k === key) continue;
        const raw = rawGet(k);
        let expired = false;
        try { const e = JSON.parse(raw); expired = e.exp && e.exp < now(); } catch { expired = true; }
        if (expired) { rawRemove(k); total -= m.size; delete ix[k]; }
      }
      const lru = Object.entries(ix).filter(([k]) => k !== key).sort((a, b) => a[1].at - b[1].at);
      for (const [k, m] of lru) {
        if (total <= quota) break;
        rawRemove(k); total -= m.size; delete ix[k];
      }
      rawSet(key, env); saveIndex(ix);
    },
    get(key) {
      const raw = rawGet(key);
      if (raw == null) return null;
      let env; try { env = JSON.parse(raw); } catch { return null; }
      if (env.v !== version) return null; // version isolation
      if (env.exp && env.exp < now()) { rawRemove(key); return null; }
      const ix = index(); if (ix[key]) { ix[key].at = now(); saveIndex(ix); }
      return env.data;
    },
  };
}

function stripPrivate(v) {
  if (Array.isArray(v)) return v.map(stripPrivate);
  if (v && typeof v === "object") {
    const o = {};
    for (const [k, val] of Object.entries(v)) if (!k.startsWith("_")) o[k] = stripPrivate(val);
    return o;
  }
  return v;
}
let pending = null;
function patchList(setData, items) {
  // Coalesce same-tick calls into one microtask flush; path patches only.
  if (!pending) {
    pending = { setData, items: [] };
    queueMicrotask(() => {
      const { setData: sd, items: all } = pending; pending = null;
      const patch = {};
      all.forEach((it, i) => { patch[`list[${i}]`] = stripPrivate(it); });
      if (byteLen(JSON.stringify(patch)) <= SETDATA_LIMIT) { sd(patch); return; }
      // split into <64KB chunks, still path patches, never full table
      let chunk = {};
      for (const [k, v] of Object.entries(patch)) {
        if (byteLen(JSON.stringify({ ...chunk, [k]: v })) > SETDATA_LIMIT && Object.keys(chunk).length) {
          sd(chunk); chunk = {};
        }
        chunk[k] = v;
      }
      if (Object.keys(chunk).length) sd(chunk);
    });
  }
  pending.items.push(...items);
}

function computeNavHeight(sys, menu) {
  return sys.statusBarHeight + (menu.top - sys.statusBarHeight) * 2 + menu.height;
}
function planNavigation(stack, url) {
  if (stack.length >= 10) return { action: "redirectTo", url };
  return { action: "navigateTo", url };
}
module.exports = { fetchAll, withAuth, makeStorage, patchList, computeNavHeight, planNavigation, MAX_CONCURRENCY, SETDATA_LIMIT };
