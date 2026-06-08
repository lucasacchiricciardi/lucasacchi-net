## 2024-05-18 - [Schwartzian Transform for Client-side Sorting]
**Learning:** Recalculating metrics (like tag intersections) inside an array `.sort()` comparator loop leads to severe O(N²) performance degradation in this codebase.
**Action:** Use the Schwartzian transform pattern (map -> sort -> unmap) to pre-calculate expensive operations during a single O(N) pass when sorting client-side arrays.
