## 2026-06-22 - [Storage Quota Exceeded during LocalStorage Migrations]
**Learning:** [When transitioning legacy `localStorage` keys to a unified key structure containing large payloads (like offline datasets), allocating the new unified key *before* deleting the old redundant keys can exceed the origin's 5MB quota, causing a silent migration failure.]
**Action:** [Always ensure that space is freed up by calling `localStorage.removeItem()` on legacy keys *before* calling `localStorage.setItem()` for the new payload, ensuring safe data migration without breaking offline capabilities.]
