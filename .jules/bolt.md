
## 2024-05-18 - Avoid O(n log n) sorting recalculations via Schwartzian transform
**Learning:** Calculating heavy metrics (like array intersections) inside a `.sort()` comparator function results in the metric being recalculated every time elements are compared. Because sorting is typically O(n log n), this results in an O(n² log n) overall time complexity in worst-case scenarios, potentially blocking the main thread for large arrays.
**Action:** Use the Schwartzian transform pattern: use `.map()` to pre-calculate the score for each element in an O(n) pass, then `.sort()` based on the pre-calculated score, and finally use `.map()` again to extract the original elements.
