## 2026-06-11 - Initializing Bolt Journal
**Learning:** Initializing journal to track performance learnings.
**Action:** Use this file to record critical performance insights.
## 2026-06-11 - O(N²) array sorting anti-pattern in Vanilla JS
**Learning:** In `getRelatedArticles` inside `src/home/main.js`, tag intersection length is calculated continuously inside `Array.prototype.sort()`, resulting in O(N²) performance degradation for array sorting due to redundant filtering.
**Action:** Always pre-calculate expensive sorting keys using the Schwartzian transform pattern (map -> sort -> unmap) for O(N) evaluation instead of repeatedly executing it inside the comparator.
