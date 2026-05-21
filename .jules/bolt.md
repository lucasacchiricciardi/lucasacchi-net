## 2026-05-21 - Schwartzian Transform for Tag Intersections
**Learning:** Found a performance bottleneck in `getRelatedArticles` where array intersection `a.tags.filter(t => currentTags.includes(t))` was computed inside a `.sort()` loop, causing O(N² log N) behavior.
**Action:** Applied the Schwartzian transform (pre-calculating intersections in a single pass O(N) before sorting) to optimize array sorting operations.
