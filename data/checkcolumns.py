import argparse
import os
import sys

def list_xlsx_columns(path, sheet_name=None):
    try:
        from openpyxl import load_workbook
    except ImportError:
        print("ERROR: openpyxl is not installed. Run: pip install openpyxl", file=sys.stderr)
        sys.exit(1)

    wb = load_workbook(filename=path, read_only=True, data_only=True)
    if sheet_name and sheet_name not in wb.sheetnames:
        print(f"ERROR: Sheet '{sheet_name}' not found. Available: {wb.sheetnames}", file=sys.stderr)
        sys.exit(1)

    sheet_names = [sheet_name] if sheet_name else wb.sheetnames
    results = {}
    for s in sheet_names:
        ws = wb[s]

        first_row = next(ws.iter_rows(min_row=1, max_row=1, values_only=True), None)
        if first_row is None:
            results[s] = []
            continue

        headers = []
        for idx, val in enumerate(first_row, start=1):
            if val is None or str(val).strip() == "":

                headers.append(_num_to_col_letter(idx))
            else:
                headers.append(str(val))
        results[s] = headers
    return results

def list_csv_columns(path):
    import csv
    with open(path, "r", newline="", encoding="utf-8") as f:
        reader = csv.reader(f)
        try:
            first = next(reader)
        except StopIteration:
            return {"CSV": []}
    cols = [c if (c is not None and str(c).strip() != "") else f"column_{i+1}" for i, c in enumerate(first)]
    return {"CSV": cols}

def _num_to_col_letter(n: int) -> str:
    letters = []
    while n > 0:
        n, r = divmod(n - 1, 26)
        letters.append(chr(r + ord('A')))
    return ''.join(reversed(letters))

def main():
    ap = argparse.ArgumentParser(description="List column names from an .xlsx or .csv file without loading the full data.")
    ap.add_argument("path", help="Path to the .xlsx or .csv file")
    ap.add_argument("--sheet", help="Sheet name (for .xlsx). If omitted, all sheets are listed.")
    args = ap.parse_args()

    path = "ElevFormated.xlsx"
    if not os.path.isfile(path):
        print(f"ERROR: File not found: {path}", file=sys.stderr)
        sys.exit(1)

    ext = os.path.splitext(path)[1].lower()
    if ext in [".xlsx", ".xlsm"]:
        results = list_xlsx_columns(path, sheet_name=args.sheet)
    elif ext == ".csv":
        results = list_csv_columns(path)
    else:
        print("ERROR: Supported extensions are .xlsx, .xlsm, or .csv", file=sys.stderr)
        sys.exit(1)

    print("=== Column Names ===")
    for name, cols in results.items():
        print(f"[{name}] ({len(cols)} columns)")
        for i, c in enumerate(cols, start=1):
            print(f"  {i}. {c}")

if __name__ == "__main__":
    main()
