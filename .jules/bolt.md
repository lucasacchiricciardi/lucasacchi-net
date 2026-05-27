## 2024-05-27 - [Sorting Optimization]
**Learning:** Calculating tag intersections in `getRelatedArticles` during the array `.sort()` comparator loop leads to O(n²) performance degradation.
**Action:** Use the Schwartzian transform pattern (pre-calculating expensive operations during a single O(n) pass) when sorting arrays by computationally heavy metrics to avoid performance degradation.
