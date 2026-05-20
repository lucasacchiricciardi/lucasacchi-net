## 2026-05-20 - Pre-calculate computationally expensive logic outside of sort comparator
**Learning:** The Schwartzian transform pattern avoids O(N log N) overhead for expensive recalculations inside a sorting comparator function, reducing performance degradation significantly.
**Action:** Use Schwartzian transform (map to pre-calculate, sort by mapped value, un-map) instead of repeatedly calculating intersection scores when sorting data.
