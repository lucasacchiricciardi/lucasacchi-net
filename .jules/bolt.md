## 2026-06-20 - Schwartzian Transform for O(N^2) sorting in related articles
**Learning:** Recalculating tag intersections inside Array.prototype.sort() comparator causes O(N^2) performance degradation in this codebase.
**Action:** Use the Schwartzian transform pattern (map -> sort -> unmap) to pre-calculate expensive operations during a single O(N) pass.
