# Portal audit release gate

This change is a **draft** until Triton IT provisions and verifies the audit storage and runs authenticated desktop/mobile acceptance tests. The portal is publicly hosted static code; all journal files must remain in Triton's authenticated Microsoft 365 storage. No journal data, credentials or actual employee records belong in this repository.

## Tenant setup required

In the IT SharePoint Shared Documents library, provision the folder `Triton Management Portal/Portal Audit Events`. Use a restricted permission model approved by the Microsoft 365 administrator. Portal editor identities need enough delegated access to resolve the folder and create event files, but should not be granted unrestricted read/edit/delete of other audit records. Authorized audit reviewers need read access. SharePoint retention/versioning or a server-side append-only service is needed for tamper resistance. The browser cannot enforce these permissions. Verify permissions with separate representative editor and reviewer accounts before enabling this change.

The application records an intent before each identified application-owned Graph drive/workbook write and an outcome after it. If the intent cannot be written, the business mutation is blocked; if an outcome cannot be written, the earlier intent remains unconfirmed and the user sees a warning not to repeat the action. Multi-request transactions are represented as separate operations; the journal does not claim to make them atomic. Actual source record changes (including before/after and reasons for asset edits) remain in their own authorized stores. The cross-module journal intentionally omits request/response bodies, bearer tokens, upload URLs, file paths and employee/contract field values. SharePoint file author/time is authoritative for the audit UI. Direct edits outside the portal, external systems, and browser-only UI preferences are not covered.

## Pre-production acceptance
- Verify audit folder access, write-intent and outcome with one approved fictional test record per writable module; do not edit existing production records as test data.
- Check access separation and retention with the site administrator; unauthorized roles must not be able to browse the journal.
- Verify the existing shared asset worksheet with an approved test asset: required transfer note, before/after location, standalone note, another user's view and refresh persistence.
- Validate actual branch coordinates and map tile connectivity; unknown locations remain listed and unpinned.
- Test desktop 1440px and mobile 390px with authenticated account; verify audit search, outcome filters, map zoom, map drilldown, no horizontal overflow.
- Confirm journal unavailability blocks changes, no duplicate business writes on outcome failure, and rollback plan.
- Do not merge/deploy until these steps pass. Github CI uses an isolated fictional fixture and mocked Graph responses; it cannot verify tenant permissions or production persistence.
