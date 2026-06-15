
## 2024-05-18 - Redundant LocalStorage Caching Anti-Pattern
**Learning:** In architectures utilizing web workers and offline-first capabilities, storing the entire dataset containing multiple languages redundantly under language-specific keys (e.g. `lsn_articles_en` and `lsn_articles_it`) wastes both CPU cycles during decompression/compression and extremely limited `localStorage` quota space.
**Action:** Always store the full dataset once under a single shared key and filter in memory by language when caching offline-first data, rather than partitioning full datasets redundantly per-language key.
