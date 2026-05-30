## 2024-05-30 - [Array Sorting Optimization]
**Learning:** Recalculating expensive metrics (like array tag intersections) directly inside a `.sort()` comparator function creates an anti-pattern that leads to severe O(N^2) or O(N log N) evaluations, degrading performance significantly when sorting related items.
**Action:** Use the Schwartzian transform pattern (map -> filter/sort -> unmap) to pre-calculate expensive metrics during a single O(N) pass prior to sorting.
