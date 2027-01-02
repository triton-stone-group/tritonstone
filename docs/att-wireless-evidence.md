# AT&T Mobility eBonding — portal evidence contract (pending approval)

The equipment cards and carrier filter are prepared for **read-only** AT&T data.
This does not create an API connection, change Premier, run an API request, or
schedule another job.

When AT&T grants access and confirms cost, use the existing approved private sync
infrastructure. Add a trusted backend writer for the normalized file
`Dell Sync/att-wireless-snapshot.json` in the existing private IT SharePoint
inventory folder. Never put the snapshot, real identifiers, bearer tokens,
API credentials, or carrier response payloads in GitHub or static web assets.
Limit write permissions on this file to the authorized sync identity and designated
administrators; verify effective permissions before enabling it. The existing
administrator-only equipment evidence boundary is deliberately unchanged.

## Normalized schema 1

The wrapper is an application contract, not a representation of AT&T's raw API.
It must be populated only from authorized, successful carrier API reads:

- `schema`: 1; `source`: `att-mobility-ebonding`; `complete`: true only after
  successful inventory retrieval for the approved accounts; `refreshedUtc`: UTC
  ISO timestamp of completed retrieval.
- `lines`: array, maximum 10,000. Each line: `phone` (US 10-digit or +1 number
  string), `imei` (string; empty if carrier does not report one),
  optional `serialNumber` (string), `status` (normalized carrier status),
  `statusVerifiedUtc` (UTC ISO timestamp of successful status observation).
  Allowed verified statuses: active, suspended, inactive, cancelled/canceled,
  disconnected. Unrecognized status stays yellow; do not guess.
- Optional `usage`: `asOfUtc` (UTC ISO timestamp of successful usage observation),
  `dataBytes`, `voiceMinutes`, `messages` (nonnegative numeric current-billing-cycle
  estimates, missing values omitted/null). Normalize units using AT&T's actual
  documentation and response; never infer 0 from missing or unavailable data.
  Display decimal GB; usage is not real-time signal strength or proof of a working
  modem. Store no unnecessary billing or subscriber data.
- Do not fabricate a current verification timestamp from old records, local
  spreadsheet values, or file modification time. Publish only the last successful
  complete snapshot; a failed sync must not reset its timestamps.

Exact unique phone and IMEI must identify the same line in both inventories (and
serials must agree if both are reported). Missing/duplicate/conflicting data and
status older than 36 hours remain yellow, with last verification where available.
When the private snapshot has not been published (Graph 404), a neon-pink API-pending
indicator highlights the missing integration; inaccessible/failed/malformed reads
remain yellow. A 404 alone does not prove carrier entitlement is absent.
A reported inactive status is red, an exact fresh active status is green, and
explicit noncellular/no recorded line cards are neutral. Usage has its own freshness
timestamp; current usage is never inferred from an active status.

Cards and filters read the private file only on demand, once per inventory load/
refresh, with no new background polling or scheduled task. The next inventory
refresh after a successful backend sync will show the new evidence. End-to-end
production validation requires AT&T-issued read-only access, confirmation of
status and usage semantics, write permissions for the trusted backend, a complete
private snapshot, and exact matching against Premier. No production data was
used in the unit tests.
