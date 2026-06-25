## 2025-06-25 - [O(N^2) Array Sorting Degradation]
**Learning:** [Recalculating metrics (e.g., tag intersections) directly inside an array `.sort()` comparator loop leads to severe O(N^2) performance degradation.]
**Action:** [Use the Schwartzian transform pattern (map -> sort -> unmap) to pre-calculate expensive operations during a single O(N) pass when sorting client-side arrays.]
