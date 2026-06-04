## 2024-06-04 - Schwartzian Transform for O(N) Array Sorting
**Learning:** Found an O(N²) sorting bottleneck in `getRelatedArticles` (`src/home/main.js`). Calculating array intersections directly inside the `Array.prototype.sort()` comparator forces recalculations on every single comparison step.
**Action:** Implemented the Schwartzian transform (map -> filter -> sort -> map) to calculate intersections once in O(N), significantly improving performance.
