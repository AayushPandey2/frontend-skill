# Independent holdout, epoch 1

**All three candidates passed 4/4 private checks on one shared case.** Axe reported no violations. Color contrast remained incomplete in all 42 scans.

The custodian selected the sole small offline case from a six-case commitment. The other five remain unused. The selection record used seed `28113`. The case category fixed the selection, and the generator exposes no sampling seed. Baseline and B were scored with concealed arm labels before opening the key. D was a later, unblinded comparison against those stored results using the same sealed checks. The custodian knew the case and did not generate the contenders’ answers personally. Each candidate used a fresh, read-only `gpt-6.2-sol` session, the unchanged imported `trial()`, identical prompt bytes, and a 300-second limit.

| Arm | Pass | Fail | Unverified | Seconds | Input tokens | Cached input | Output tokens | Reasoning output | HTML bytes |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Baseline | 4 | 0 | 0 | 76.72 | 78081 | 61824 | 3330 | 115 | 9566 |
| B | 4 | 0 | 0 | 79.33 | 76165 | 54400 | 3503 | 58 | 9953 |
| D | 4 | 0 | 0 | 75.82 | 66197 | 55936 | 3324 | 87 | 9757 |

All three processes exited successfully. Reported cache-write input tokens were zero. The timing and cache observations come from individual runs. One shared case cannot establish general superiority, full accessibility, or a reproducible cost difference.

## Browser evidence

Offline Chromium 160.0.8195.19 with Playwright 1.66.0 exercised 320, 360, 390, 768, 1024, 1366 and 1440 CSS-pixel widths. The private archive includes state captures, screenshots, videos, browser events, generation logs, and axe-core 4.14.1 reports. Automated scans cannot establish full conformance.

| Arm | Screenshots | Videos | Axe scans | Scans with violations | Scans with incomplete checks | Page errors | States with horizontal overflow |
|---|---:|---:|---:|---:|---:|---:|---:|
| Baseline | 47 | 7 | 14 | 0 | 14 | 0 | 0 |
| B | 47 | 7 | 14 | 0 | 14 | 0 | 0 |
| D | 47 | 7 | 14 | 0 | 14 | 0 | 0 |

## SHA-256 commitments

| Record | SHA-256 |
|---|---|
| Sealed six-case manifest | `676aecf199a4161f21623ebfe05a1666d3b78ea7332b58a4a23a0f888fadc3fe` |
| Imported runner | `ccd8174370681f2834c1d9b668632b2c21f24dc9029ad3c8e9aaf29b16d8725d` |
| Original evidence manifest | `1603fade1fe17766f4eb1f49241e23b9e44579a85ba61f067ee158d2b3fa4d61` |
| Follow-up evidence manifest | `8cf37b956e8ecd94c71878a3fbf8029d90862ada619070c0e207db712b5a2da6` |
| Baseline guide tree | `828c856e5338994e8602860769105e9da22c3fcac78d1202b2922c6a0253f4b9` |
| Baseline HTML | `a33cb9d097a84ba7cba50f10bf9ec227b405390c0aa58ca42af77bb629e3c09d` |
| Baseline Run metadata | `7aaefad1757082c96175f9622bced4c86a8a4cc7b8c5f9495044eed98adfcc79` |
| Baseline Event log | `90d466a1189333bc1455fa984bdfd21f522cd44b404515342cf18d905d15719f` |
| B guide tree | `f072403770520dd12940029d97717a2b000836f984fae8337885acd0ce220f88` |
| B HTML | `a23e81bf0280f46b036c9de858456dd8ec4991bdb4a02cab7831ea91f040955d` |
| B Run metadata | `bee81d61b10c8a93bebb3ae4e64fbf306d8d558cf259f9f066664f47aee1e457` |
| B Event log | `211f10c9d4e3495a66699e8f66712064f7f56d68b0ee90acb39f601fbf37a426` |
| D guide tree | `484a57e7ecc880671897bc9c67d6fcabb72d2bc05410681da08371f4c1400f1b` |
| D HTML | `fdd4f34e066b82f5789606ced85fb331757ad6ccc9121306cd5fd336fcdd89d1` |
| D Run metadata | `4365b098b032510ec28ee6c48dc9c2e30f637bccfb4cabee3cb9eb9847b5b8d9` |
| D Event log | `e9eef248049d3385b04f213184cac1782f646753133d2c0f54a0242e9297d948` |

Guide tree digests cover the concatenated lowercase SHA-256 file hashes, each followed by two spaces, its relative path and a line feed, sorted by Python path order and excluding `.git` and `node_modules`. The custodian retains the private sources and evidence outside the repository.
