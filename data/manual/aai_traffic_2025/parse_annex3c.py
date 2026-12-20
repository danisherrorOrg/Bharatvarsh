"""Turn the text layer of AAI's Annexure III (FY 2024-25) into annex3c_total_passengers.csv.

Usage: python parse_annex3c.py annex3.txt > annex3c_total_passengers.csv, where annex3.txt is the PDF's text
(pypdf, one "=====PAGE n" line before each page). Annexure III-C (total passengers, domestic + international)
starts on page 5. A row is: serial, Hindi name, English name, March 2025, March 2024, %, FY 2024-25, FY 2023-24, %.
"""
import csv
import re
import sys

lines = open(sys.argv[1]).read().split("=====PAGE 5")[1].splitlines()
row = re.compile(r"^\d+\s+.*?\s((?:[A-Z][A-Z.\-]*)(?:[ ]?[A-Z(][A-Z.()\- ]*)*?)\s+(\d+)\s+(\d+)\s+(\S+)\s+(\d+)\s+(\d+)\s+(\S+)\s*$")
w = csv.writer(sys.stdout, lineterminator="\n")
w.writerow(["airport", "passengers_2024_25", "passengers_2023_24"])
for ln in lines:
    if re.match(r"^\d+\s+\D", ln) and (m := row.match(ln)):
        w.writerow([m.group(1).strip(), m.group(5), m.group(6)])
