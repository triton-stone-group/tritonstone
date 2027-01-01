# Asset Management simplification log — December 31, 2026

## Restore point
Immutable pre-change commit: 78b07b843fac8d3754e938359cc96c51c001e02d.
The restore branch preserves that application source; this document adds documentation only.

## Releases
- fc1ef34d693febe3054db88f6412038364a694fe — Group navigation, open Active Devices by default, collapse advanced filters, employee assigned-device dialog, warranty-first lifecycle, dashboard operational focus.
- 19d03f610abff0b4ef3bfde08bdabaa8507cc80c — Do not report a partial warranty total on a cold dashboard; load warranty details on demand. Remove redundant dashboard availability shortcut.

No data, assignment, permissions, automated sync settings, or historical records were intentionally changed. Previously authorized routes remain available, including legacy equipment links.

## Verification
First release publication and portal regression tests passed. Live administrator view: 502 active devices, 163 phones, 1 retired/disposed device, 71 models, 18 reported available, 16 reconciliation assets / 36 review items, 3 location-review assets. The employee-name dialog showed assigned equipment and opened its existing detail record. Financials remained accessible; 57 priced records of 503 (including historical records). Lifecycle after hardware enrichment: 25 known expired, 216 future, 261 unknown. Stock eligibility requires independent verification (an activation-pending test device was previously included); do not change inventory as part of this UX release.

## Rollback
Prefer a targeted revert of the two commits in reverse order, preserving later unrelated changes. Compare changes and verify permissions and live counts before republishing. Do not reset the main branch or alter inventory data to restore UI behavior.
