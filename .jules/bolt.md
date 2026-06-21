
## 2024-06-21 - [Array Sorting Performance]
**Learning:** Recalculating metrics (like tag intersections) directly inside an array `.sort()` comparator loop can lead to severe O(N²) performance degradation in Vanilla JavaScript.
**Action:** Use the Schwartzian transform pattern (map -> sort -> unmap) to pre-calculate expensive operations during a single O(N) pass before sorting.
