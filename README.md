# writing-app-logger
Logs the Trom Besisi writing activity

## Where session records go (Google Sheet)

Both `/api/log` (Pre-Basic: Main Idea, Opinion) and `/api/log-a2` (A2 Economics, A2 Business) write
ONE record per student session to the Google Sheet. Airtable is no longer used.
Settings are Vercel environment variables (Settings > Environment Variables, then redeploy):

| Variable | Value |
|---|---|
| `SHEETS_WEBHOOK_URL` | Apps Script web app URL (ends in `/exec`) |
| `SHEETS_SECRET` | same value as `SECRET` in the Apps Script's Script Properties |

- **If the Sheet fails:** the write is tried 3 times. If all fail, the record is printed in the Vercel
  function log (search `UNSAVED RECORD`) so it can be added by hand. Vercel keeps logs only briefly.
- **Rollback:** in Vercel, promote the previous deployment (needs the old `AIRTABLE_*` variables).
- **Different spreadsheet:** change `SHEET_ID` in the Apps Script's Script Properties. No Vercel change.
- **Moving the spreadsheet to another Drive folder:** nothing to change (the file ID stays the same).
- Health check: open `/api/log` or `/api/log-a2` in a browser. It writes nothing.

The Apps Script code is in `apps-script/Code.gs`. Tabs: Pre-Basic, A2 Economics, A2 Business, A2 Communications.
