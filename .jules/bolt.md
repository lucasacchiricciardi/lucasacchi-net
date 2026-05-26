## 2024-05-26 - [Schwartzian Transform for Sorting]
**Learning:** Array .sort() comparator can run multiple times for the same elements. Calculating heavy metrics like array intersections during sort leads to O(n^2) performance degradation.
**Action:** Use the Schwartzian transform pattern to pre-calculate expensive operations during a single O(n) pass before sorting.
