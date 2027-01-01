# Central persistence contract

Company records and uploaded source reports belong in the authorized Triton Microsoft 365 shared source of truth, never in a browser or public repository. All users should open the same company record, subject to the existing access policy. Personal dashboard layouts, weather ZIP and workflow preferences are saved in each authenticated employee's work OneDrive, isolated by Microsoft identity. Browser session/authentication and navigation state and disposable display caches must never be authoritative.

- A saved record is not complete until the cloud service confirms the write; verify versions/read-back. Never silently fall back to browser storage when credentials, permissions or network access fail.
- Preserve concurrent changes using ETags and conditional writes. Surface conflicts and allow the user to reopen the current version.
- Shared review decisions and archived source reports use the existing shared Asset Management storage; keep audit reason and access enforcement intact.
- Existing operational modules that route to the owner's OneDrive and permission-approved item IDs are cloud-backed but not universally shared editable. Before enabling collaborative writes, migrate each source to a canonical company-owned shared location, verify existing data and permissions, and test with an authorized second user. Do not widen permissions or create separate per-user copies of company records.
- Personal preferences are not company records. Never store another employee's settings under the current account.
- For future development, test first save, permissions failure, reload/new browser session, concurrent edit, and second authorized account for shared company data. Do not claim cross-device verification without testing.
