## 2024-06-06 - Schwartzian Transform for O(N²) array filter
**Learning:** Found an O(N²) performance bottleneck in `getRelatedArticles` where tag intersection was repeatedly calculated inside the `.sort()` comparator loop.
**Action:** Use the Schwartzian transform pattern (map -> filter -> sort -> unmap) to pre-calculate expensive operations once per item in an O(N) pass, significantly improving sorting performance.
