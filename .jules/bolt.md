## 2024-05-18 - Schwartzian Transform for Tag Filtering
**Learning:** In `getRelatedArticles`, sorting by array intersection calculation on every comparison (O(n log n) comparisons, each taking O(n) due to `.filter()`) can be expensive as the number of articles grows. Pre-calculating tag overlap per article (Schwartzian transform) is needed to avoid O(n²) performance degradation.
**Action:** Always pre-calculate expensive metrics before running `.sort()` in JavaScript arrays when iterating large collections.
