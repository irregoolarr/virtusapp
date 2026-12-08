# VirtusMS Documentation

Developer and maintainer documentation for **VirtusMS (VMS)**, the operations platform of the Virtus
Management Service Team. It describes what every feature does, the rules behind it, and where that
behaviour lives in the code.

The top-level [`README.md`](../README.md) covers installation, deployment and a short tour of each
workflow. These pages go deeper and are written for whoever maintains or extends the app later.

> Written against commit `203a258` ("Products & Solutions, Targets, Teams, Recog; Closed final; Kurs removed").
> When you change a behaviour described here, update the page in the same commit.

## Contents

### Start here
| Page | What it covers |
|---|---|
| [Architecture](architecture.md) | Stack, folder layout, request lifecycle, conventions, how to add a module |
| [Data model](data-model.md) | Every table and column, relationships, delete rules, JSON column shapes |
| [Operations](operations.md) | Environment variables, setup, deploy, backups, health check, testing |

### Features (what the app does and why)
| Page | Module(s) |
|---|---|
| [Service Numbers](features/service-numbers.md) | Contract registry, Service Type auto-assignment, price breakdown, status, Recog |
| [Corrective Maintenance](features/corrective-maintenance.md) | Corrective records, CM tabs, multi-ticket problems, SLA, Resolve/Close/Reopen, CM report + PDF |
| [Preventive Maintenance](features/preventive-maintenance.md) | Preventive records, planned visits, checklists, completion, reminders |
| [Implementations, POC & Pipeline](features/implementations-poc-pipeline.md) | Project rollouts, Go-Live, POC decisions, sales deals |
| [Products, Solutions, Targets & Teams](features/products-targets-teams.md) | Product catalogue, solution categories, yearly targets, teams, Product Assigned |
| [Customers & Partners](features/customers-partners.md) | Customer accounts and business partners |
| [Dashboard, Reports & Notifications](features/dashboard-reports-notifications.md) | Executive dashboard, Reports page, CSV export, email digest, notification bell, sidebar badges |
| [Events & Email](features/events-and-email.md) | Scheduled reminders, SMTP vs Sandbox Outbox, email log |
| [Users, Roles & Sessions](features/users-roles-auth.md) | Sign-in, sessions and idle timeout, RBAC, user management, profile |
| [Recycle Bin, Activity History & Comments](features/recycle-bin-history-comments.md) | Soft delete + restore, per-record timeline, notes |

### Reference
| Page | What it covers |
|---|---|
| [Scheduler & automatic alerts](scheduler-and-alerts.md) | The 60-second background loop and every email the system sends on its own |
| [API reference](api-reference.md) | Every HTTP endpoint: method, permission, input, output |
| [Code reference](code-reference.md) | Every server service, shared helper and library module, function by function |
| [Frontend](frontend.md) | Pages, providers, shared UI components, the CM report editor bridge |
| [Maintainer notes](maintainer-notes.md) | Known quirks, gaps and gotchas found while writing these docs |

## Glossary

| Term | Meaning |
|---|---|
| **VMS / VirtusMS** | This application. |
| **Service Number** | A customer contract / circuit (`service_numbers`). Everything operational hangs off it. |
| **PID** | Project ID a service belongs to (free text on the Service Number). |
| **PIC** | Person in charge of a Service Number (`pic_user_id`); default engineer / lead of what it creates. |
| **CM** | Corrective Maintenance: break-fix incident tickets. |
| **PM** | Preventive Maintenance: planned inspection visits. |
| **CM amount / PM amount** | How many corrective tickets / preventive visits the contract includes (`cm_count`, `pm_count`). Sets the number of tabs on the records. |
| **CM Option** | `Standard`, `Managed Service` (both limited by the CM amount) or `Unlimited` (no limit). |
| **Record** | One Corrective (`CMR-…`) or Preventive (`PMR-…`) record per Service Number (`maintenance_records`). |
| **Tab / slot** | "CM 1 … N" or "Preventive 1 … N" on a record. Tab *k* unlocks when tab *k-1* is finished. |
| **SLA** | Service Level Agreement target for resolving a corrective ticket (`due_date`). |
| **Recog / Not Recog** | Revenue recognition flag on a Service Number, set by hand, with a Recog Date. Drives target achievement. |
| **Target** | A product's yearly Rupiah target for Products (installation) and Services (maintenance). |
| **Product Assigned** | Products a user is responsible for (`user_products`); decides which targets they see. |
| **POC** | Proof of Concept trial. |
| **Go-Live** | Finishing an Implementation project (handover). |
| **Sandbox Outbox** | Email mode when no SMTP host is configured: messages are only logged, never sent. |
| **WIB** | Western Indonesia Time (UTC+7). Emails and visit times are expressed in WIB. |
| **IDR / Rupiah** | The only currency. Stored as whole rupiah in `bigint` columns. |

## Record codes

Codes are derived from the row id reserved from the table's own Postgres sequence
(`nextSequence()` in `src/server/services/common.ts`), so they are unique and never reused after a delete.

| Prefix | Example | Table | Format |
|---|---|---|---|
| `CM` | `CM-2026-007` | `corrective_maintenances.ticket_code` | `PREFIX-<current year>-<id, 3+ digits>` |
| `PM` | `PM-2026-012` | `preventive_maintenances.plan_code` | same |
| `CMR` / `PMR` | `CMR-2026-003` | `maintenance_records.record_code` | same |
| `IMP` | `IMP-2026-004` | `implementations.project_code` | same |
| `POC` | `POC-2026-002` | `poc_records.poc_code` | same |
| `PIP` | `PIP-2026-010` | `pipeline_deals.deal_code` | same |
| `EVT` | `EVT-2026-001` | `events.event_code` | same |
| `CUST` | `CUST-014` | `customers.code` | `CUST-<id, 3+ digits>` (no year) |
| `PTR` | `PTR-005` | `business_partners.code` | `PTR-<id, 3+ digits>` (no year) |
| Service Number | `SRV-JKT-0001` | `service_numbers.service_number` | Typed by the user, stored upper-case, unique |
| SKU / License | `FG-100F` | `products.sku` | Typed by the user, stored upper-case, unique |

The year in a code is the year the record was **created**, not a contract year.
