## 2024-05-23 - [Optimization] Schwartzian Transform for Tag Intersection

**Learning:** Computing array intersections inside a `.sort()` comparator loop causes severe O(n²) performance degradation on large datasets, because the comparator is called O(N log N) times.
**Action:** Always pre-calculate expensive metrics (like intersections, filters, mapping) in a single O(N) loop before applying `.sort()`, known as the Schwartzian Transform.
