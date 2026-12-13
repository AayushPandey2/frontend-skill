# Independent holdout, epoch 2

**Baseline and E each passed 4/4 private checks.** This comparison covers one additional case. It cannot establish overall superiority or a stable cost difference.

The custodian verified both layers of the original six-case commitment and the existing selection receipt. The sealed ordering used seed `8371` after excluding the case already used. Four cases remain unused. The seed orders cases only. There was no reroll.

Both fresh read-only `gpt-6.2-sol` sessions used identical prompt bytes, the same imported `trial()` and a 300-second limit. Both logs ended in a completed turn. An interruption left the baseline without its final process record. The custodian extracted the complete page directly from its log using the frozen runner’s rule. Baseline process exit and duration remain unverified. E exited successfully. Both logs reported zero cache-write input tokens.

The original two-option key digest matched the earlier receipt, potentially exposing assignment. The custodian shuffled the labels again before opening the pages, committed the new mapping and recorded scores before revealing it. This was a single custodian review with access to the private criteria.

| Arm | Pass | Fail | Unverified | Seconds | Input tokens | Cached input | Output tokens | Reasoning output | HTML bytes |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Baseline | 4 | 0 | 0 | Unknown | 75437 | 53888 | 4359 | 26 | 13488 |
| E | 4 | 0 | 0 | 92.75 | 66896 | 56192 | 4075 | 40 | 12703 |

## Offline browser evidence

Playwright 1.66.0 ran Chromium 160.0.8195.19 offline at widths of 320, 360, 390, 600, 768, 1024, 1366 and 1440 CSS pixels. Each arm produced 104 screenshots, eight videos and 16 axe-core 4.14.1 scans. Across both arms there were zero external requests, page errors, states with horizontal overflow or reported axe violations. Color contrast was incomplete in all 32 scans. Full accessibility remains unverified.

## SHA-256 commitments

| Record | SHA-256 |
|---|---|
| Sealed six-case manifest | `676aecf199a4161f21623ebfe05a1666d3b78ea7332b58a4a23a0f888fadc3fe` |
| Selection receipt | `668b02ea08b5691a835272248b6fe5811582e400291f10aa1612856f9d7cf35a` |
| Imported runner | `ccd8174370681f2834c1d9b668632b2c21f24dc9029ad3c8e9aaf29b16d8725d` |
| Private evidence manifest | `52dcac2e9dda3ecd83a9804b691e275cebb8e572ac6beed038e677c339647206` |
| Pre-reveal score manifest | `bf44b44ac4c3115976f201067fffc605d2a9cec800c5fafe0ea2ba4aae9f0d25` |
| Baseline guide tree | `828c856e5338994e8602860769105e9da22c3fcac78d1202b2922c6a0253f4b9` |
| Baseline HTML | `886cb6d646e6fafcb427903f084f9c4f20ad652ec69fb1ab6fb7dc3a1954cc6b` |
| Baseline event log | `0558b632fd51d7e0fee91ab6eea4e7952aa75e3962ba1fb0b4d8eb4307be3f4d` |
| Baseline recovered metadata | `858db54ee85f5eaa93ad15821f72ac02f1670a9adf8aa4d8319365d72bca4281` |
| E guide tree | `803e9c1506d5a3f95e9a401d12de918e33ec7dfd82a537b57793db7ab3f0a019` |
| E HTML | `8ef41a066aceac5b3d044a954a30c5ed2fede460e5247c2e4d7c87c78f62349a` |
| E event log | `8b9a36574dcf88f2a032c9ab6a6ebe397f62c6a3cceadf15a813c581962c16fe` |
| E run metadata | `9c11624c2c60f7326a040d8cd21ac3670dfd097510c054aaafbbe9a1d584ca65` |

Guide hashes use the same relative-path tree digest as epoch 1. The evidence archive remains private outside the repository.
