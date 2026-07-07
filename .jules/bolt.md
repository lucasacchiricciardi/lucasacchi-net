## 2023-11-20 - [O(N²) Array Sort Comparator Degradation]
**Learning:** [Recalculating metrics directly inside an array `.sort()` comparator loop leads to severe O(N²) performance degradation. In `src/home/main.js` (`getRelatedArticles`), `filter()` inside `sort()` meant tags intersections were computed repeatedly for the same articles across many comparisons.]
**Action:** [Use the Schwartzian transform pattern (map -> sort -> unmap) to pre-calculate expensive operations during a single O(N) pass prior to sorting.]
