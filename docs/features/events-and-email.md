# Events & Email

**Page:** `/events` (tabs *Schedules* and *Outbox*) · **API:** `/api/events`, `/api/events/process`,
`/api/settings` · **Permissions:** `events:read`, `events:write`, `events:dispatch`, `events:delete`,
`settings:manage` · **Code:** `src/server/services/events.ts`, `src/lib/mailer.ts`,
`src/server/services/settings.ts`, `src/server/services/activities.ts` (`notifyByEmail`)

## Scheduled reminder events

User-defined reminder emails, one-time or recurring.

| Field | Notes |
|---|---|
| Code | `EVT-YYYY-###` |
| Title, Description | Description is the email body fallback. |
| Event type | `PM Reminder`, `SLA Alert`, `Contract Renewal`, `POC Review`, `Implementation Milestone`, `Weekly Report`, `Custom Event` (label only). |
| Linked module + ref code | `corrective`, `preventive`, `implementation`, `poc`, `service`, `pipeline`, `general` + free-text code. Informational; nothing is looked up. |
| Scheduled at | The event time. |
| Reminder minutes before | The email fires this many minutes **before** `scheduledAt` (default 60). |
| Recurrence | `Once`, `Daily`, `Weekly`, `Monthly`. |
| Recipients | ≥ 1 valid email. |
| Email subject / body | Required. |
| Status | `Scheduled`, `Sent`, `Paused`, `Failed`. |

`next_run_at` = `scheduledAt − reminderMinutesBefore` on create, and again on update **only when
`scheduledAt` is sent** (an update that only changes `reminderMinutesBefore` does not move `next_run_at`).

### Firing (`processDueEvents()` in `lib/mailer.ts`)
Every scheduler tick (60 s) and on **Run Due Reminders** (`POST /api/events/process` with an empty body):

1. Select events with `status = 'Scheduled'` and `next_run_at ≤ now`.
2. Send each through `sendAlertEmail()` (subject falls back to `[VirtusMS <type>] <title>`, body to the
   description; recipients fall back to the first two active users if empty).
3. Update: `last_sent_at = now`; status `Failed` if delivery failed, else `Scheduled` (recurring) or `Sent`
   (once); recurring events move `next_run_at` forward by one day / week / month (`computeNextRunDate`).

A module-level `processingDue` flag prevents overlapping runs **in the same process**.

**Send Now** (`POST /api/events/process` `{ eventId }`, `events:dispatch`) → `dispatchEventNow()` sends
immediately and rolls the schedule the same way. The same endpoint without `eventId` also runs all
[scheduled checks](../scheduler-and-alerts.md) and returns their counts.

Paused events are never sent. Deleting an event moves it to the Recycle Bin (its email logs keep
`event_id` and get it back on restore).

## Email transport (`sendAlertEmail()`)

Every email the app sends — events, ticket notifications, alerts, digests, test mail — goes through
`sendAlertEmail({ eventId?, recipients, subject, body, attachments? })`:

```mermaid
flowchart TD
  A[sendAlertEmail] --> C{SMTP host configured?}
  C -- no --> S[Insert email_alert_logs<br/>mode sandbox_outbox, status Simulated]
  C -- yes --> N[nodemailer.sendMail<br/>8 s connection timeout]
  N -- ok --> OK[log mode smtp, status Sent, messageId]
  N -- error --> F[log mode smtp, status Failed, errorMessage]
```

- Configuration: `getSmtpConfig()` merges `app_settings.smtp_config` over the `SMTP_*` env vars, field by
  field. **No host = Sandbox Outbox**: nothing leaves the server, everything is logged (useful for testing).
- Empty recipient list → sends to `defaultAlertEmail` (default `noc@virtusms.io`, set in Settings).
- The message has a plain-text part and a simple branded HTML part (subject + body, escaped).
- Attachments (CM report PDFs) are passed through to nodemailer.
- Every attempt is written to `email_alert_logs`, shown in Events → *Outbox* and the Dashboard.

### Record notifications (`notifyByEmail()`)
Business emails tied to a record (ticket logged, resolved, overdue…) use `notifyByEmail()` in
`server/services/activities.ts`, which calls `sendAlertEmail()` and then adds an **Activity History**
entry of type `Email` with recipients, delivery status, attachment names and the body. It never throws.

The full list of automatic emails is in [Scheduler & automatic alerts](../scheduler-and-alerts.md#every-email-the-system-sends).

## Settings page (`/settings`, `settings:manage`)

`GET /api/settings` → `{ smtp (password masked as ••••••••, hasPassword), ops, session }`;
`PUT /api/settings` with any of `smtp`, `ops`, `session`.

| Section | Fields | Effect |
|---|---|---|
| SMTP Email Alerting Transport | host, port, secure (TLS), user, password, from, default alert email | Stored in `app_settings.smtp_config`. Sending the mask (or nothing) keeps the stored password. Leave host empty for Sandbox Outbox. |
| SLA & Contract Alert Thresholds (`ops_preferences`) | Organization Display Name, Default SLA Warning Days (1–365), **Critical Escalation (Minutes)** (5–1440). `currencySymbol` is also stored but has no input. | Only *Critical Escalation (Minutes)* is used by the server (`runSlaChecks`). The others are stored but not read anywhere yet. |
| Session | Idle timeout: 15 min, 30 min, 1 h, 2 h, 4 h, 8 h, 1 day | See [Users, Roles & Sessions](users-roles-auth.md#idle-timeout). Clears the server's 30 s policy cache. |

**Send test alert**: `POST /api/settings` `{ recipient? }` (`events:dispatch`) sends a test email to the
given address or the current user.
