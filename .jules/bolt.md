## 2024-05-18 - Schwartzian Transform for Array Sorting
**Learning:** Calculating metrics (like tag intersections for related articles) directly inside an array `.sort()` comparator loop leads to severe O(N²) performance degradation.
**Action:** Use the Schwartzian transform pattern (map/reduce -> sort -> map) to pre-calculate expensive operations during a single O(N) pass prior to sorting.
