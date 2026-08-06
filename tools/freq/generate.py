#!/usr/bin/env python3
"""Create TypeScript seed entries from a FrequencyWords processed list.

Input is TSV/CSV-like text with ``word`` and ``zipf`` columns (a header is
optional). The script deliberately does not download or bundle corpus data.
"""
from __future__ import annotations

import argparse
import pathlib


def read_rows(path: pathlib.Path):
    rows = []
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        fields = line.split()
        if len(fields) < 2:
            continue
        try:
            score = float(fields[1])
        except ValueError:
            continue
        word = fields[0].strip().lower()
        if word:
            rows.append((word, score))
    return rows


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("input", type=pathlib.Path)
    parser.add_argument("output", type=pathlib.Path)
    args = parser.parse_args()
    rows = read_rows(args.input)
    total = sum(count for _, count in rows)
    rows = rows[:5000]
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with args.output.open("w", encoding="utf-8", newline="\n") as stream:
        stream.write(f"export const SEED_TOTAL = {int(total)};\nexport const SEED_FREQUENCIES = [\n")
        for word, count in rows:
            stream.write(f"  [{word!r}, {int(count)}],\n")
        stream.write("] as const;\n")


if __name__ == "__main__":
    main()
