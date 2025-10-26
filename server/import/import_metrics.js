// server/import/import_metrics.js
const fs = require("fs");
const { parse } = require("csv-parse");
const admin = require("firebase-admin");

// ---- CONFIG ----
// CSV columns (exact header names):
// Timestamp,Anomaly,Anomaly@type,Client_Name,Client_Name@type,Metric_Name,Metric_Name@type,Server_Name,Server_Name@type,Value,Value@type
const CSV_PATH = process.argv[2] || "../../data/aiops_clean.csv";

// Initialize Firebase Admin using GOOGLE_APPLICATION_CREDENTIALS env var
admin.initializeApp({ credential: admin.credential.applicationDefault() });
const db = admin.firestore();

// Firestore path guard: Firestore does NOT allow "/" in collection/doc IDs
function assertValidPathSegment(label, segment, rowNum) {
  if (segment == null || segment === "") {
    throw new Error(`[Row ${rowNum}] ${label} is empty; cannot build path.`);
  }
  if (typeof segment !== "string") segment = String(segment);
  if (segment.includes("/")) {
    // Do NOT auto-fix; you asked to keep names exactly. Fail fast with a clear error.
    throw new Error(
      `[Row ${rowNum}] ${label} contains "/" which is not allowed in Firestore path segments: "${segment}"`
    );
  }
  return segment;
}

(async () => {
  const parser = fs
    .createReadStream(CSV_PATH)
    .pipe(parse({ columns: true, cast: false, trim: false }));

  let batch = db.batch();
  let count = 0;
  let rowNum = 1; // header is row 1; first data row is 2

  for await (const row of parser) {
    rowNum++;

    // ---- Read raw fields EXACTLY as they are ----
    const Timestamp = row["Timestamp"];                         // string (required)
    const AnomalyRaw = row["Anomaly"];                          // number (we will cast)
    const Anomaly_type = row["Anomaly@type"];                   // string
    const Client_Name = row["Client_Name"];                     // string
    const Client_Name_type = row["Client_Name@type"];           // string
    const Metric_Name = row["Metric_Name"];                     // string (required → collection name)
    const Metric_Name_type = row["Metric_Name@type"];           // string
    const Server_Name = row["Server_Name"];                     // string (may be empty)
    const Server_Name_type = row["Server_Name@type"];           // string
    const ValueRaw = row["Value"];                              // number (we will cast)
    const Value_type = row["Value@type"];                       // string

    // ---- Validate path parts (no normalization, but forbid "/") ----
    const metricCollection = assertValidPathSegment("Metric_Name", Metric_Name, rowNum);
    const docId = assertValidPathSegment("Timestamp", Timestamp, rowNum);

    // ---- Cast only the two numeric fields, keep everything else AS-IS ----
    // If they are empty strings, store null; else cast to Number
    const Anomaly = (AnomalyRaw === "" || AnomalyRaw == null) ? null : Number(AnomalyRaw);
    const Value = (ValueRaw === "" || ValueRaw == null) ? null : Number(ValueRaw);

    // Optional: basic timestamp sanity check (won't change the stored value)
    if (typeof Timestamp !== "string" || Timestamp.length < 10) {
      console.warn(`[Row ${rowNum}] Suspicious Timestamp string: "${Timestamp}"`);
    }

    // ---- Build document reference: /{Metric_Name}/{Timestamp} ----
    const docRef = db.collection(metricCollection).doc(docId);

    // ---- Build payload: keep exact keys (including @type) ----
    const payload = {
      Timestamp,                // string, exactly as in CSV
      Anomaly,                  // number or null
      "Anomaly@type": Anomaly_type ?? "",
      Client_Name: Client_Name ?? "",
      "Client_Name@type": Client_Name_type ?? "",
      Metric_Name: Metric_Name ?? "",
      "Metric_Name@type": Metric_Name_type ?? "",
      Server_Name: Server_Name ?? "",
      "Server_Name@type": Server_Name_type ?? "",
      Value,                    // number or null
      "Value@type": Value_type ?? ""
    };

    batch.set(docRef, payload);
    count++;

    // Commit in batches (stay under 500 ops)
    if (count % 400 === 0) {
      await batch.commit();
      batch = db.batch();
    }
  }

  if (count % 400 !== 0) {
    await batch.commit();
  }

  console.log(`✅ Imported ${count} docs into top-level collections by Metric_Name with doc IDs = Timestamp.`);
})().catch((err) => {
  console.error("Import failed:", err);
  process.exit(1);
});
