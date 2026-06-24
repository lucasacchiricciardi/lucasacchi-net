## 2024-05-15 - [Schwartzian Transform for Client-Side Sorting]
**Learning:** Recalculating expensive metrics (like array intersections) directly inside a `.sort()` comparator loop causes severe O(N²) performance degradation.
**Action:** Use the Schwartzian transform pattern (map -> sort -> unmap) to pre-calculate these metrics in a single O(N) pass prior to sorting.
