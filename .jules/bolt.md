## 2024-06-19 - O(N²) array sort metrics calculation
**Learning:** In frontend JS code bases, calculating metrics (like tag intersections for related articles) directly inside an array `.sort()` comparator loop leads to severe O(N²) performance degradation.
**Action:** Use the Schwartzian transform pattern (map -> filter -> sort -> unmap) to pre-calculate expensive metrics during a single O(N) pass prior to sorting.
