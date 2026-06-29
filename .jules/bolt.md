## 2024-06-29 - [Schwartzian Transform for Client-Side Filtering & Sorting]
**Learning:** Filtering and sorting arrays based on calculated intersections (like tags) directly within the array `.sort()` comparator recalculates those intersections O(N²) times, severely degrading performance.
**Action:** When filtering or sorting data locally based on expensive calculations, use the Schwartzian transform: `reduce` to filter and map elements to an object caching the calculation (`{article: a, count: sharedCount}`), `.sort()` by the cached metric, and `.map()` back to the original element.
