# CM Report editor

VirtusMS serves this file at `/api/maintenance/corrective/report-template` and shows it in a frame on the
**Resolved** page of a Corrective ticket (see `src/components/maintenance/CmReportEditor.tsx`); the app stores the
data per ticket and generates the PDF on the server (`src/server/pdf/cmReportPdf.ts`). The fields, tables and
what must be filled in are described in `src/shared/cmReport.ts`: keep it in step when the template changes.

`cm-report.html` is an editable HTML version of the Word template *Template_General_CM_Report_Blue.docx*
(Laporan Corrective Maintenance). It is one self-contained file with no dependencies.

## Using it

Open `cm-report.html` in a browser and click any text to edit it.

- **Tables**: use **+ Tambah …** to add a row. Hover a row to move it up (↑), duplicate it (⧉) or delete it (✕). Row numbers update automatically.
- **Checkboxes** (Severity, Remote/Onsite, OK/N/A): click to select.
- **Dates and times**: click to open the calendar / clock picker. They are stored as ISO values (`2026-12-01`, `09:00`, `2026-12-01T08:15`) and shown as DD/MM/YYYY (the cover shows the long form, e.g. *Selasa, 01 Desember 2026*).
- **Logos, screenshots, signatures**: click a box to upload an image, drag one in, or select the box and press Ctrl+V.
- **Shared fields**: the customer, product and vendor names are typed once on the cover page and then fill in automatically in the page header, footer and paragraphs.
- **Saving**: drafts autosave in the browser. **Save JSON** / **Load JSON** move the data in and out; **Export HTML** downloads a read-only filled-in copy; **Print / PDF** prints A4 pages, one chapter (BAB) per page, with the running header and *Halaman X dari Y* footer.

## Embedding in an app

Data is stored as JSON: `{ fields: {...}, images: {...}, tables: { revisions, servers, timeline, actions, postcheck, shots } }`.

URL options:

| Parameter | Effect |
|---|---|
| `?mode=view` | read-only and toolbar hidden (add `&toolbar=on` to keep it) |
| `?toolbar=off` | hide the toolbar even when editable (the app has its own buttons) |
| `?storage=off` | no browser autosave (use this when your app stores the data) |
| `?storageKey=abc` | separate autosave slot, e.g. one per report id |

Same page (script access):

```js
CMReport.getData();            // -> JSON object
CMReport.setData(json);        // load a saved report
CMReport.onChange(data => {}); // called after every edit (debounced)
CMReport.setEditable(false);
CMReport.reset();              // blank template
CMReport.exportHTML();         // static HTML string
CMReport.print();
```

In an `<iframe>` (postMessage):

```js
frame.contentWindow.postMessage({ type: 'cm:setData', data }, '*');
frame.contentWindow.postMessage({ type: 'cm:getData' }, '*');   // replies { type: 'cm:data', data }
frame.contentWindow.postMessage({ type: 'cm:setEditable', value: false }, '*');
frame.contentWindow.postMessage({ type: 'cm:guides', value: true }, '*');     // outline every editable field
frame.contentWindow.postMessage({ type: 'cm:highlight', targets }, '*');     // mark missing values in red
frame.contentWindow.postMessage({ type: 'cm:focus', target }, '*');          // scroll to one of them
frame.contentWindow.postMessage({ type: 'cm:setLocked', keys }, '*');        // fixed text: not editable, reset to the template wording
// target: { kind: 'field', key } | { kind: 'table', table } | { kind: 'cell', table, row, col }
window.addEventListener('message', e => {
  if (e.data?.type === 'cm:change') save(e.data.data);         // also: 'cm:ready', and 'cm:activity' (at most every 15 s
});                                                              // while the user works in the frame: keeps the session alive)
```

Images are stored inside the JSON as data URLs, downscaled to 1800 px on upload and always re-encoded as PNG
or JPEG (the formats the PDF can embed).
