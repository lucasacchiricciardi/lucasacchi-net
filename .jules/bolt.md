## 2025-02-28 - [Performance] O(N²) Arrays sort penalty in getRelatedArticles

**Learning:** Recalculating expensive metrics such as array tag intersection (`a.tags.filter(...)`) directly inside an `.sort()` comparator loop leads to massive $O(N^2)$ performance degradation in frontend performance. This happens because `.sort()` calls the comparator multiple times for the same elements.

**Action:** Always pre-calculate the weights or scores of items in a single O(N) pass using the Schwartzian transform pattern (map -> sort -> unmap), especially in client-side arrays when elements require comparisons against non-primitive structures (e.g., sets of tags or relationships).
