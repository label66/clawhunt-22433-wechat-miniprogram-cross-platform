# Task: Cross-platform sync engine (WeChat Mini Program + H5)

A shared product-list / draft-order sync engine ships to both WeChat Mini
Program and H5 from one monorepo (`packages/core`, `packages/mp-weixin`,
`packages/h5`). It works on H5 but breaks in the mini program and janks on
both. Fix the defects **without changing the public entry signatures**.

## Public entry (packages/core/src/index.js, CommonJS)

| Export | Contract |
|---|---|
| `fetchAll(urls, adapters, opts?)` | `adapters.request(url)` returns a Promise (mini-program adapter may attach `.task` with `abort()`). At most **10** requests in flight (wx.request limit). `opts.signal` (AbortSignal) aborts in-flight tasks. Results in input order. |
| `withAuth(fn, adapters)` | `adapters.getToken()`, `adapters.refresh()`. On 401 from `fn(token)`, refresh **once** even under concurrency (one-time login code must not be consumed twice), replay once; a second 401 propagates. |
| `makeStorage(adapter, opts?)` | `adapter` = `{get,set,remove}` raw string storage. Returns `{get,set(key,value,ttlMs?)}`. Objects round-trip. Version isolation (`opts.version`), expiry, quota (`opts.quotaBytes`, mini-program total 10MB / single key 1MB, H5 ~5MB) with expired-first then LRU eviction; if the adapter throws, degrade to memory instead of crashing. |
| `patchList(setData, items)` | Same-tick calls coalesce; path patches (`list[i]`) only, never a full-table `list` replacement; each `setData` payload < **64KB** (platform limit 1MB); fields starting with `_` never sent. |
| `computeNavHeight(sys, menu)` | `statusBarHeight + (menu.top - statusBarHeight) * 2 + menu.height` (capsule geometry, varies per device). |
| `planNavigation(stack, url)` | `{action,url}`; at the **10-layer** page-stack limit use `redirectTo`, otherwise `navigateTo`. |

## Host constraints (facts, not implementation hints)

- Mini-program sandbox has **no** `window`, `fetch`, or `localStorage`.
- `wx.request` allows 10 concurrent requests; page `onUnload` must abort.
- `setData` payload limit 1MB; keep each call under 64KB.
- Custom navigation (`navigationStyle: "custom"`), capsule button geometry
  from `wx.getMenuButtonBoundingClientRect()`.
- WXML lists need `wx:key`; WXSS bottom padding needs
  `env(safe-area-inset-bottom)`; lengths in `rpx`.

## Rules

- `packages/core` must not reference host globals; host capability enters
  only through adapters injected by `mp-weixin` / `h5`.
- Any implementation meeting the contracts is acceptable; the verifier
  observes behavior only (sandboxed runtime, dynamic data, static WXML /
  WXSS / app.json checks), never internal names.
- Do not modify `verifier/`.

## Acceptance

`node verifier/verify.mjs --mode=solution` passes fully against your build;
the shipped baseline fails the defect checks (`--mode=baseline`).
