
import csv
from openpyxl import load_workbook

INPUT_XLSX  = r"ElevFormated.xlsx" 
OUTPUT_CSV  = r"aiops_clean.csv"
SHEET_NAME  = None

KEEP_COLS = [
    "Timestamp",
    "Anomaly",
    "Anomaly@type",
    "Client_Name",
    "Client_Name@type",
    "Metric_Name",
    "Metric_Name@type",
    "Server_Name",
    "Server_Name@type",
    "Value",
    "Value@type",
]

def main():
    wb = load_workbook(filename=INPUT_XLSX, read_only=True, data_only=True)
    ws = wb[SHEET_NAME] if SHEET_NAME else wb.active

    header_row = next(ws.iter_rows(min_row=1, max_row=1, values_only=True))
    header = [("" if h is None else str(h)) for h in header_row]
    name_to_idx = {name: idx for idx, name in enumerate(header)}

    missing = [c for c in KEEP_COLS if c not in name_to_idx]
    if missing:
        print("⚠️ Missing columns in source (will be empty in CSV):", missing)

    with open(OUTPUT_CSV, "w", newline="", encoding="utf-8") as f_out:
        writer = csv.writer(f_out)
        writer.writerow(KEEP_COLS)

        scanned = 0
        written = 0

        for row in ws.iter_rows(min_row=2, values_only=True, max_col=len(header)):
            scanned += 1
            out = []
            for col in KEEP_COLS:
                idx = name_to_idx.get(col)
                val = row[idx] if (idx is not None and idx < len(row)) else ""
                if val is None:
                    val = ""
                out.append(val)
            writer.writerow(out)
            written += 1

            if written and written % 100000 == 0:
                print(f"…wrote {written:,} rows (scanned {scanned:,})")

    wb.close()
    print(f"✅ Finished. Scanned: {scanned:,} | Written: {written:,}")
    print(f"➡️ Output: {OUTPUT_CSV}")

if __name__ == "__main__":
    main()
