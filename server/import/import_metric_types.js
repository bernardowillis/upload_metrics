// server/import/import_metric_types.js
const fs = require("fs");
const { parse } = require("csv-parse");
const admin = require("firebase-admin");

// CSV esperado con cabeceras EXACTAS (incluye @type):
// Timestamp,Anomaly,Anomaly@type,Client_Name,Client_Name@type,Metric_Name,Metric_Name@type,Server_Name,Server_Name@type,Value,Value@type
const CSV_PATH = process.argv[2] || "../../data/aiops_clean.csv";

admin.initializeApp({ credential: admin.credential.applicationDefault() });
const db = admin.firestore();

// Valida que el segmento de path sea válido (Firestore no permite "/")
function assertValidPathSegment(label, segment, rowNum) {
  if (segment == null || segment === "") {
    throw new Error(`[Row ${rowNum}] ${label} está vacío; no se puede crear documento.`);
  }
  if (typeof segment !== "string") segment = String(segment);
  if (segment.includes("/")) {
    throw new Error(
      `[Row ${rowNum}] ${label} contiene "/" (no permitido en IDs de Firestore): "${segment}"`
    );
  }
  return segment; // sin normalizar: tal cual
}

(async () => {
  const parser = fs
    .createReadStream(CSV_PATH)
    .pipe(parse({ columns: true, cast: false, trim: false }));

  const seen = new Set(); // para evitar duplicados en memoria
  let batch = db.batch();
  let count = 0;
  let rowNum = 1; // header = 1

  for await (const row of parser) {
    rowNum++;

    const metricName = row["Metric_Name"]; // EXACTO del CSV
    if (metricName == null || metricName === "") {
      // Saltamos métricas vacías (si las hubiera)
      continue;
    }

    // Evita re-escribir el mismo Metric_Name muchas veces
    if (seen.has(metricName)) continue;
    seen.add(metricName);

    // Validar ID de documento (sin cambiar el valor)
    const docId = assertValidPathSegment("Metric_Name", metricName, rowNum);

    const docRef = db.collection("Metric_Types").doc(docId);
    batch.set(docRef, {
      // Contenido solicitado: solo el Metric_Name, tal cual.
      Metric_Name: metricName,
    });

    count++;
    if (count % 400 === 0) {
      await batch.commit();
      batch = db.batch();
    }
  }

  if (count % 400 !== 0) await batch.commit();

  console.log(`✅ Creados/actualizados ${count} documentos en "Metric_Types/{Metric_Name}"`);
})().catch((err) => {
  console.error("Import failed:", err);
  process.exit(1);
});
