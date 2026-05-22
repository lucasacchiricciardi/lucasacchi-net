## 2024-05-18 - Schwartzian Transform for Tag Intersections
**Learning:** Computing array intersections inside a `.sort()` comparator degrades performance to O(n²) because the sort function compares elements multiple times, re-evaluating the intersection on every pass.
**Action:** Use a Map-Sort-Map approach (Schwartzian transform) to pre-calculate the intersection scores in an initial O(n) pass, sort by those pre-calculated scores, and then map back to the original objects.
