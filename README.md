# Cross-Platform Sync Engine (WeChat Mini Program + H5)

Monorepo product-list / draft-order sync engine with six planted defect
classes (host globals in core, token-refresh stampede, wx.request
concurrency/abort, H5 storage corruption/quota, setData flooding, capsule
navigation) and a black-box verifier simulating the mini-program sandbox.

## Layout

- `workspace/` — shipped buggy monorepo (`packages/core|mp-weixin|h5`).
- `solution/` — reference solution; `bash solution/apply.sh` overlays it.
- `verifier/verify.mjs` — black-box verifier (node:vm sandbox without
  window/fetch/localStorage, local HTTP token server, dynamic payloads,
  static WXML/WXSS/app.json checks). Zero npm dependencies.
- `docs/verification-log.md` — recorded real runs: baseline FAIL, solution PASS.
- `docs/github-actions-verify.yml` — reference CI copy (see CI status).

## Run it (copy-paste)

```bash
node verifier/verify.mjs --mode=baseline   # expect FAIL (exit 1)
bash solution/apply.sh
node verifier/verify.mjs --mode=solution   # expect 23/23 PASS (exit 0)
```

Requires Node >= 18 only; no install step, no network beyond localhost.

## CI status

GitHub Actions is **not currently enabled** on this repository (the upload
token has no workflows permission, HTTP 403), so there are no CI runs to
point at. A ready-to-use workflow is kept at
`docs/github-actions-verify.yml`; copy it to `.github/workflows/verify.yml`
to enable. Evidence is the local run log in `docs/verification-log.md`.
