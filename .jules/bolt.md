## 2025-06-23 - [Optimize Related Articles Selection]
**Learning:** Recalculating tag intersections directly inside array `.sort()` loops causes severe O(N²) performance degradation when displaying related articles.
**Action:** Use the Schwartzian transform pattern (map -> sort -> unmap) or reduce to pre-calculate expensive matching scores during a single O(N) pass, avoiding redundant calculations during sorting.
