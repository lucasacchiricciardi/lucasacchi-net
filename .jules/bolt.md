## 2024-06-30 - Avoid O(N²) Performance Degradation in Client-side Sorting
**Learning:** Recalculating metrics (e.g., tag intersections) directly inside an array `.sort()` comparator loop leads to severe O(N²) performance degradation.
**Action:** Use the Schwartzian transform pattern (map -> sort -> unmap) to pre-calculate expensive operations during a single O(N) pass when sorting client-side arrays.
