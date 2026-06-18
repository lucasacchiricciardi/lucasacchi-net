## 2024-06-18 - Avoid O(N²) array sorting with Schwartzian transform
**Learning:** Sorting arrays in JavaScript using a comparison function that involves recalculating shared items (e.g. `tag` intersections) for every comparison creates severe O(N²) performance degradation.
**Action:** Use the Schwartzian transform pattern (map -> sort -> unmap) to pre-calculate expensive operations during a single O(N) pass when sorting client-side arrays.
