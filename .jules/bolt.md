## 2024-05-24 - Initial Learnings
**Learning:** The project uses Vanilla JS with specific conventions and has some performance-sensitive areas like sorting arrays.
**Action:** Be careful with array iterations and sorting, especially Schwartzian transform pattern is mentioned in memory for sorting.
## 2024-05-24 - O(N²) Sort Comparator Anti-Pattern
**Learning:** Recalculating metrics like tag intersections directly inside an array `.sort()` comparator loop leads to severe O(N²) performance degradation.
**Action:** Use the Schwartzian transform pattern (map -> sort -> unmap) implemented via `reduce`, `sort`, and `map` to pre-calculate expensive operations during a single O(N) pass when sorting client-side arrays.
