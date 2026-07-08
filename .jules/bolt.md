## 2024-05-24 - Optimize array filtering with early returns
**Learning:** Checking shorter strings (like titles and tags) before longer text fields (like article content) avoids expensive string allocations (like `.join(' ')`) and unnecessary full text scans during client-side array filtering.
**Action:** When implementing client-side search or filtering, always use short-circuit logic (early returns) and evaluate the least expensive/shortest data properties first before falling back to full content scanning.
