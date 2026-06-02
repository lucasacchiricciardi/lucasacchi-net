## 2024-06-25 - Avoid redundant recalculations inside .sort() comparators
**Learning:** In frontend arrays sorted dynamically, performing repetitive complex calculations inside an array `.sort()` comparator loop causes significant O(N²) slowdowns, particularly noticeable when sorting lists or checking tag intersections.
**Action:** Use the Schwartzian transform pattern (map -> sort -> unmap) to cache the results of expensive operations (e.g. tag overlaps) once per item prior to sorting, reducing time complexity to O(N log N).
