## 2026-05-25 - [Schwartzian Transform for `getRelatedArticles`]
**Learning:** Found an O(n²) performance degradation in `getRelatedArticles` because tag intersection calculations were taking place during the `.sort()` comparator loop.
**Action:** Always pre-calculate expensive operations using the Schwartzian transform pattern before running sort on computationally heavy metrics.
