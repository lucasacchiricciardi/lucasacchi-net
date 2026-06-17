
## 2024-05-18 - [Schwartzian Transform for Tag Intersections]
**Learning:** Re-calculating tag intersections (shared tags count) repeatedly inside the sorting `.sort()` comparator loop leads to severe O(N²) degradation. This was a critical performance bottleneck for the related articles section.
**Action:** Always use the Schwartzian transform pattern (map -> sort -> unmap) or `.reduce()` to pre-calculate expensive operations during a single O(N) pass when sorting client-side arrays.
