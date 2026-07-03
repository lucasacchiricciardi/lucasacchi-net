## 2024-05-18 - Client-Side Array Operations
**Learning:** Recalculating metrics inside `sort()` loops (like tag intersections) causes O(N²) time complexity degradation. Additionally, checking large text fields before shorter strings in search filters wastes CPU cycles.
**Action:** Use the Schwartzian transform (map -> sort -> unmap) to calculate sort keys in O(N) time. Implement early returns (short-circuit logic) and check shorter strings (titles/tags) before content when filtering.
