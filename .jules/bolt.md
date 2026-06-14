## 2025-06-14 - [O(N²) Anti-Pattern in Array Sorting]
**Learning:** Recalculating metrics (e.g., tag intersections) directly inside an array `.sort()` comparator loop leads to severe O(N²) performance degradation.
**Action:** Use the Schwartzian transform pattern (map -> sort -> unmap) to pre-calculate expensive operations during a single O(N) pass when sorting client-side arrays.
