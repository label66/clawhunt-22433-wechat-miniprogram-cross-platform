
// Legacy core: directly touches host globals (breaks in mini-program sandbox).
async function fetchAll(urls, adapters) {
  // BUG: unbounded concurrency, no abort handling
  return Promise.all(urls.map((u) => adapters.request(u)));
}
async function withAuth(fn, adapters) {
  try { return await fn(await adapters.getToken()); }
  catch (e) {
    if (e && e.status === 401) {
      // BUG: every concurrent caller refreshes; one-time code consumed repeatedly
      const t = await adapters.refresh();
      return fn(t);
    }
    throw e;
  }
}
function storageSet(key, value) {
  // BUG: H5 stores "[object Object]", no version/expiry/quota handling
  window.localStorage.setItem(key, value);
}
function storageGet(key) { return window.localStorage.getItem(key); }
function patchList(setData, items) {
  // BUG: full-table setData incl. private fields; one call per item
  items.forEach((it, i) => setData({ [`list[${i}]`]: it }));
  setData({ list: items });
}
function computeNavHeight(sys, menu) {
  return 64; // BUG: hard-coded, overlaps capsule on many devices
}
function planNavigation(stack, url) {
  return { action: "navigateTo", url }; // BUG: ignores 10-layer limit
}
module.exports = { fetchAll, withAuth, storageSet, storageGet, patchList, computeNavHeight, planNavigation };
