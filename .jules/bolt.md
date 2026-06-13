## 2024-05-30 - Initial creation\n**Learning:** Creating the file.\n**Action:** Use this file to record critical learnings.
## 2026-06-13 - Schwartzian Transform for Client-Side Sorting
**Learning:** Recalculating metrics (like tag intersections) directly inside an array `.sort()` comparator loop leads to severe O(N²) performance degradation when rendering related content client-side.
**Action:** Use the Schwartzian transform pattern (map -> sort -> unmap) to pre-calculate expensive operations during a single O(N) pass before sorting.
