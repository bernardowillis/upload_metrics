const fs = require("fs");
const { parse } = require("csv-parse");
const admin = require("firebase-admin");


const CSV_PATH = process.argv[2] || "../../data/aiops_firebase.csv";


admin.initializeApp({ credential: admin.credential.applicationDefault() });
const db = admin.firestore();


function assertValidPathSegment(label, segment, rowNum) {
  if (segment == null || segment === "") {
    throw new Error(`[Row ${rowNum}] ${label} is empty; cannot build path.`);
  }
  if (typeof segment !== "string") segment = String(segment);
  if (segment.includes("/")) {
    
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
  let rowNum = 1;

  for await (const row of parser) {
    rowNum++;

    const Timestamp = row["Timestamp"];
    const AnomalyRaw = row["Anomaly"]; 
    const Anomaly_type = row["Anomaly@type"];      
    const Client_Name = row["Client_Name"];                  
    const Client_Name_type = row["Client_Name@type"];       
    const Metric_Name = row["Metric_Name"];                
    const Metric_Name_type = row["Metric_Name@type"];           
    const Server_Name = row["Server_Name"];                   
    const Server_Name_type = row["Server_Name@type"];          
    const ValueRaw = row["Value"];                              
    const Value_type = row["Value@type"];                   

    
    const metricCollection = assertValidPathSegment("Metric_Name", Metric_Name, rowNum);
    const docId = assertValidPathSegment("Timestamp", Timestamp, rowNum);

    
    const Anomaly = (AnomalyRaw === "" || AnomalyRaw == null) ? null : Number(AnomalyRaw);
    const Value = (ValueRaw === "" || ValueRaw == null) ? null : Number(ValueRaw);

    
    if (typeof Timestamp !== "string" || Timestamp.length < 10) {
      console.warn(`[Row ${rowNum}] Suspicious Timestamp string: "${Timestamp}"`);
    }

   
    const docRef = db.collection(metricCollection).doc(docId);

    
    const payload = {
      Timestamp,                
      Anomaly,               
      "Anomaly@type": Anomaly_type ?? "",
      Client_Name: Client_Name ?? "",
      "Client_Name@type": Client_Name_type ?? "",
      Metric_Name: Metric_Name ?? "",
      "Metric_Name@type": Metric_Name_type ?? "",
      Server_Name: Server_Name ?? "",
      "Server_Name@type": Server_Name_type ?? "",
      Value,                    
      "Value@type": Value_type ?? ""
    };

    batch.set(docRef, payload);
    count++;

    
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
