## 2024-05-19 - [O(N²) Array Sort Degradation]
**Learning:** Found a severe O(N log N) -> O(N²) array sorting anti-pattern in `getRelatedArticles`. It was re-calculating array intersection properties iteratively inside a sort compare function, meaning array intersections fired for every comparison step.
**Action:** Always pre-calculate complex sorting dependencies ahead of `.sort()` via the Schwartzian transform (map to objects with sort value -> sort -> map back).
