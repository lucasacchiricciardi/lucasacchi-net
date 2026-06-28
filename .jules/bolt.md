## 2026-06-28 - Optimize Related Articles Sort
**Learning:** Found O(N²) calculation in `getRelatedArticles` sort comparator where tag intersections were repeatedly calculated for every comparison.
**Action:** Use Schwartzian transform (map-sort-map) to pre-calculate the tag intersection count in O(N) before sorting.
