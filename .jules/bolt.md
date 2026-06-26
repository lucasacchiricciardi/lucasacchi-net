## 2024-05-19 - [O(N²) Array Sort Degradation]
**Learning:** [Recalculating intersection logic inside an array sort comparator causes severe unmeasurable performance degradation because it runs O(N log N) times rather than O(N). Javascript engines cannot optimize away redundant operations in sort callbacks.]
**Action:** [Use the Schwartzian transform (decorate-sort-undecorate) to compute heavy metrics (like tag intersections) once during a mapping phase, sort by the cached metric, and then unwrap the array.]
