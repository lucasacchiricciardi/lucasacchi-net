## 2024-06-07 - Schwartzian Transform for Client-Side Sorting
**Learning:** Recalculating metrics (like array intersections for tag matching) inside an `Array.prototype.sort()` comparator loop leads to severe O(N^2) degradation on the client side, especially when filtering large static datasets.
**Action:** Use the Schwartzian transform pattern (map -> sort -> unmap) via `reduce` to pre-calculate expensive metrics exactly once per item before sorting.
