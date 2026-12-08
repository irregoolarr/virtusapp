# Recycle Bin, Activity History & Comments

## Recycle Bin

**Page:** `/recycle-bin` (visible with any `*:delete` permission) · **API:** `/api/recycle-bin` ·
**Code:** `src/server/services/recycleBin.ts`

Every business **Delete** moves the record into `deleted_records` instead of erasing it. Entries are kept
**30 days** (`RECYCLE_BIN_DAYS`) and then purged for good.

### Modules (`BIN_MODULES`)

| Module key | Table | Permission for delete / restore / purge |
|---|---|---|
| `corrective` | `corrective_maintenances` | `maintenance:delete` |
| `preventive` | `preventive_maintenances` | `maintenance:delete` |
| `implementation` | `implementations` | `delivery:delete` |
| `poc` | `poc_records` | `delivery:delete` |
| `pipeline` | `pipeline_deals` | `pipeline:delete` |
| `customer` | `customers` | `customers:delete` |
| `partner` | `business_partners` | `customers:delete` |
| `service` | `service_numbers` | `services:delete` |
| `product` | `products` | `products:delete` |
| `solution` | `solutions` | `products:delete` |
| `event` | `events` | `events:delete` |

Not binned (hard delete): users, roles, teams, product targets, solution categories, comments, notes.

### Delete (`moveToRecycleBin(module, id, actorId)`)

In one transaction:
1. **Capture** the row as `to_jsonb(row)` (`SELECT … FOR UPDATE`).
2. Look up every foreign key pointing at that table in `pg_constraint`:
   - `ON DELETE CASCADE` → capture each child recursively (e.g. service → maintenance record → tickets →
     CM report);
   - `ON DELETE SET NULL` → remember a **relink** `{ table, column, ids, value }`;
   - anything else (no action / restrict) → abort with 409 *"Can't delete: this … is still used by n …"*.
3. Insert the bin entry: module, id, code, title, `includes` (e.g. `+ 1 maintenance record, + 3 corrective
   tickets`), payload `{ rows, relinks }`, who and when.
4. Delete the captured children **deepest first**, then the record. (Doing it manually avoids a Postgres
   ordering problem where a set-null on one FK re-checks another FK whose parent is already gone.)

Afterwards: an Activity entry `Moved to the Recycle Bin` for corrective / preventive / implementation / poc,
and an opportunistic purge of expired entries.

Activity History and comments are keyed by `(entity_type, entity_id)`, not by FK, so they **stay in place**
while the record is in the bin.

### Restore (`POST /api/recycle-bin/:id/restore`)

In one transaction, for each saved row (parents first):
1. For every outgoing FK, check the parent still exists. Missing + column NOT NULL → 409 *"Restore the …
   first"*; missing + nullable → set to null and return a note.
2. Insert only the columns that exist **now** and are in the copy, using
   `jsonb_populate_record(null::table, json)` so every column keeps its type. Columns added since the delete
   get their default; dropped columns are ignored.
3. A unique conflict (e.g. the Service Number or SKU was reused) → 409 naming the value.
4. Re-apply relinks: `UPDATE child SET col = id WHERE col IS NULL AND id IN (…)` — rows that were since
   linked to something else are left alone.
5. Delete the bin entry. Activity `Restored from the Recycle Bin`.

Records come back with their **original id and code**.

### Purge
- `DELETE /api/recycle-bin/:id` — **Delete Permanently**.
- `purgeExpired()` runs on every list and after every delete.
- Purging also deletes the Activity History and comments of every captured row that has an entity type.

`GET /api/recycle-bin` lists only entries for modules the user may delete in, with `purgeAt` dates.

## Activity History

**API:** `/api/activities` · **Code:** `src/server/services/activities.ts`, UI
`src/components/records/ActivityHistory.tsx`

A timeline per record for `corrective`, `preventive`, `implementation`, `poc` (and the entity types
`pipeline`, `customer` are accepted). Entries are written by the services:

| Type | Written by | Examples |
|---|---|---|
| `Update` | `logActivity()` in every service | Ticket Logged, Status Change, Priority Change, Assignment, Resolution, Closed, Reopened, Escalation, SLA Breach, Tickets Used, CM Report, Visit Scheduled, Rescheduled, Completed, Overdue, Project Created, Phase Change, Milestone, Blocker Raised/Cleared, Go-Live, Decision: …, Pipeline Deal, Recycle Bin |
| `Email` | `notifyByEmail()` | Category `Outgoing Email`; body holds `To:`, `Delivery: Sent/Simulated/Failed`, attachments and the message. |
| `Note` | `POST /api/activities` `{ entityType, entityId, subject, body }` | Manual notes. |

- `GET /api/activities?entityType=&entityId=` needs the module's **read** permission; adding a note needs
  its **write** permission (`ENTITY_PERMISSIONS`).
- Only **notes** can be deleted (`DELETE /api/activities/:id`), by their author or a user with
  `rbac:manage`, and the module's write permission. System history is kept for audit.
- Entries with `actor_id = null` come from the scheduler.

## Comments

**API:** `/api/comments` · **Code:** `src/server/services/comments.ts`, UI in `RecordModal`
(`showComments`)

A simple notes thread (`entity_comments`) for `corrective`, `preventive`, `implementation`, `poc`,
`pipeline`, `customer` records — used in the record windows of modules that don't show an Activity History
(e.g. Pipeline, Customers).

- `GET /api/comments?entityType=&entityId=`, `POST /api/comments` `{ entityType, entityId, body ≤ 2000 }`.
- `PATCH` / `DELETE /api/comments/:id`: **only the author** (403 otherwise). Edited comments show "edited"
  (`updated_at`).
- Comment counts per record are added to list rows (`commentCount`).
- These endpoints check that the user is signed in, but not the module's read/write permission — see
  [Maintainer notes](../maintainer-notes.md).
