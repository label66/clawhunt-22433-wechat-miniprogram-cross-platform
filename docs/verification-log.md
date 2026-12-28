# Verification log

Real runs 2026-12-28 Node v24.22.1, zero npm dependencies.

## Baseline (shipped workspace)
```
[PASS] core.loads_in_mp_sandbox
[FAIL] fetch.concurrency_le_10 — peak=25
[PASS] fetch.data_intact
[FAIL] fetch.abort_on_unload — aborted=0
[FAIL] auth.single_flight_refresh — refreshHits=8
[PASS] auth.replay_succeeds
[PASS] auth.no_replay_loop — refreshCalls=1
[FAIL] storage.object_roundtrip — core.makeStorage is not a function
[FAIL] storage.expiry — core.makeStorage is not a function
[FAIL] storage.version_isolation — core.makeStorage is not a function
[FAIL] storage.quota_lru — core.makeStorage is not a function
[FAIL] storage.h5_memory_fallback — core.makeStorage is not a function
[FAIL] setdata.same_tick_coalesced — calls=210
[PASS] setdata.each_under_64kb — max=1190
[FAIL] setdata.no_private_fields
[FAIL] setdata.no_full_table
[FAIL] nav.capsule_formula
[FAIL] nav.stack_limit_redirect
[PASS] nav.normal_navigate
[FAIL] static.wxml_wx_key
[FAIL] static.wxss_safe_area
[FAIL] static.appjson_custom_nav
[FAIL] static.core_no_host_globals

mode=baseline pass=6 fail=17 total=23
exit=1
```

## Reference solution (bash solution/apply.sh)
```
reference solution applied
[PASS] core.loads_in_mp_sandbox
[PASS] fetch.concurrency_le_10 — peak=10
[PASS] fetch.data_intact
[PASS] fetch.abort_on_unload — aborted=10
[PASS] auth.single_flight_refresh — refreshHits=1
[PASS] auth.replay_succeeds
[PASS] auth.no_replay_loop — refreshCalls=1
[PASS] storage.object_roundtrip
[PASS] storage.expiry
[PASS] storage.version_isolation
[PASS] storage.quota_lru — bytes=1856
[PASS] storage.h5_memory_fallback
[PASS] setdata.same_tick_coalesced — calls=1
[PASS] setdata.each_under_64kb — max=10471
[PASS] setdata.no_private_fields
[PASS] setdata.no_full_table
[PASS] nav.capsule_formula
[PASS] nav.stack_limit_redirect
[PASS] nav.normal_navigate
[PASS] static.wxml_wx_key
[PASS] static.wxss_safe_area
[PASS] static.appjson_custom_nav
[PASS] static.core_no_host_globals

mode=solution pass=23 fail=0 total=23
exit=0
```
