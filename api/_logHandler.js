// Shared logic for /api/log and /api/log-a2.
// (Files starting with "_" in /api are not exposed as endpoints by Vercel.)
//
// Every record goes to the Google Sheet, and only there. Settings (Vercel env):
//
//   SHEETS_WEBHOOK_URL  the Apps Script web app URL (ends in /exec)
//   SHEETS_SECRET       shared secret, must match SECRET in the Apps Script
//
// A failed write is retried. If every try fails, the record is printed to the
// Vercel function log (search "UNSAVED RECORD") so it can be added by hand.

const RETRY_DELAYS_MS = [1000, 3000];
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function writeSheets(record) {
  const url = process.env.SHEETS_WEBHOOK_URL;
  const secret = process.env.SHEETS_SECRET;
  if (!url || !secret) throw new Error("Sheets not configured");
  // Apps Script answers POST with a redirect to the result; fetch follows it.
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=UTF-8" },
    body: JSON.stringify({ secret, record }),
    redirect: "follow"
  });
  const text = await response.text();
  let data = {};
  try { data = JSON.parse(text); } catch (e) { /* HTML error page */ }
  if (!response.ok || !data.ok) throw new Error(`Sheets: ${data.error || text.slice(0, 200)}`);
}

async function writeWithRetry(record) {
  for (let i = 0; ; i++) {
    try {
      return await writeSheets(record);
    } catch (e) {
      console.error(`Sheets write failed (try ${i + 1}):`, e.message);
      if (i >= RETRY_DELAYS_MS.length) {
        console.error("UNSAVED RECORD", JSON.stringify(record));
        throw e;
      }
      await wait(RETRY_DELAYS_MS[i]);
    }
  }
}

export function makeLogHandler({ submissionMax }) {
  return async function handler(req, res) {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS, GET");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");

    if (req.method === "OPTIONS") return res.status(200).end();

    // GET: health check only. Never writes anywhere, so browser or bot visits
    // cost nothing.
    if (req.method === "GET") {
      return res.status(200).json({
        ok: true,
        target: "sheets",
        sheetsConfigured: Boolean(process.env.SHEETS_WEBHOOK_URL && process.env.SHEETS_SECRET)
      });
    }

    if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });

    try {
      // Apps send text/plain (no CORS preflight); older clients send JSON.
      let fields = req.body;
      if (typeof fields === "string") fields = JSON.parse(fields || "{}");
      fields = fields || {};

      const attempts = Number(fields["Attempts"] || 0);
      // Nothing worth storing: skip without writing anywhere.
      if (!fields["Student Name"] || attempts < 1) {
        return res.status(200).json({ ok: true, skipped: true });
      }

      const record = {
        "Student Name": String(fields["Student Name"]),
        "Teacher":      String(fields["Teacher"]    || ""),
        "Timestamp":    String(fields["Timestamp"]  || new Date().toISOString()),
        "App":          String(fields["App"]        || ""),
        "Text Title":   String(fields["Text Title"] || ""),
        "Attempts":     attempts,
        "Score":        Number(fields["Score"]      || 0),
        "Max Score":    Number(fields["Max Score"]  || 0)
      };
      // Only older app versions still send the text itself.
      if (fields["Submission"]) record["Submission"] = String(fields["Submission"]).slice(0, submissionMax);

      await writeWithRetry(record);
      return res.status(200).json({ ok: true, written: ["sheets"] });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  };
}
