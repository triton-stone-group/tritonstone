# Asset Management — pre-simplification restore point

Recorded December 31, 2026 (Eastern time), immediately before the planned interface simplification.

## Baseline

- Repository: triton-stone-group/tritonstone
- Exact baseline commit: `78b07b843fac8d3754e938359cc96c51c001e02d`
- Restore branch: `restore/asset-management-before-simplification-2026-12-31`
- Production publish workflow: 53058800885 — completed successfully for the exact baseline commit.
- Scope: Asset Management UI and its equipment, inventory, reporting, location, reconciliation and audit workflows; preserve the newly integrated Employee Setup equipment-readiness behavior as well.

This restore branch is an intentional snapshot, not a deployment branch. The commit above is the exact original production version; this documentation may be committed one revision later on the restore branch.

## Baseline behavior to preserve

- Eight existing navigation entries: Dashboard, Equipment, Locations, Lifecycle, Financials, Automation Center, Audit log, Delta.
- Dashboard and Equipment active-only inventory counts; historical retired/disposed assets remain accessible.
- Search by employee, identifiers, model and other relevant terms; all matching rows remain accessible. Debounced and progressive Equipment search.
- Employee grouping and administrator-only preferred display settings, with the original employee assignment and source identity retained.
- Available-stock lookup by destination and equipment type, including alternate locations. Treat availability as an operational classification requiring verification; test/reserved equipment must not be deployed merely because it appears in stock.
- Detailed device record, assignment, QR label, return to stock, warranty, financial evidence, technical configuration and audit history.
- Location map and branch cards, including device counts and available stock.
- Warranty and replacement planning, verified invoice costs and original invoice evidence.
- Dell sync controls, audit history, and open reconciliation queue; approved name-only differences do not reappear.
- Employee Setup equipment readiness uses asset-management inventory rather than a duplicate inventory system.

## Change-management plan

1. Simplify navigation without removing capabilities or changing access rights.
2. Simplify Equipment search/results and employee-name drill-down, using progressive disclosure.
3. Simplify the dashboard and eliminate duplicate visual summaries.
4. Move administration and maintenance functions out of the normal daily workflow; retain access for authorized administrators.
5. Keep planning and finance views accessible, clearly separating verified figures from incomplete or missing input.

Publish and verify each bounded change, recording the exact commit, deployment result, what changed, test evidence, and any known issues. Preserve normal operation and do not silently change data classifications, permissions, or inventory counts as part of a layout-only refactor.

## Rollback procedure

- Select the exact feature or phase to undo. Compare the current main branch against the baseline and the relevant later commits. Prefer a targeted revert or restoring only the affected sections/files; do not reset or force-push main.
- Where a file contains both the asset interface and unrelated newer changes, restore only the intended code block or revert the specific change. Preserve recent Employee Setup integration and other unrelated portal work.
- Run relevant regression checks and verify the deployment on the live portal, including inventory counts, search, assignments, stock, permissions and historical records.
- A full code restore is possible if explicitly approved, but it is not the normal rollback method because it could lose unrelated newer improvements.
- This is a Git code/configuration checkpoint, not a snapshot of private SharePoint/Excel business records. Changes to live assignments, invoices, audit journals or source data are not reversed by restoring the portal code. Any such restoration must be handled separately with the appropriate source-data version/history and explicit approval.

## Known review observations at checkpoint

The review identified duplicate dashboard charts, overexposed filtering, a blank replacement-date forecast, and a potential stock-classification concern for a test device. These are findings, not changes made by establishing this checkpoint. The baseline's live deployment succeeded; that is not a claim that every possible regression test passed.

