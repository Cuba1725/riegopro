#!/usr/bin/env python3
"""Convert the project's local Fontsource WOFF subsets to jsPDF-compatible TTF."""

from pathlib import Path
import math
import struct
import zlib

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "src/assets/pdf-fonts"
FONTS = {
    "Roboto-Regular.ttf": ("roboto", "roboto-latin-400-normal.woff"),
    "Roboto-Bold.ttf": ("roboto", "roboto-latin-700-normal.woff"),
    "Oswald-Bold.ttf": ("oswald", "oswald-latin-700-normal.woff"),
}


def convert_woff(source: Path) -> bytes:
    woff = source.read_bytes()
    signature, flavor, _, table_count, _, _ = struct.unpack(">4sIIHHI", woff[:20])
    if signature != b"wOFF":
        raise ValueError(f"Expected WOFF input: {source}")

    tables = []
    for index in range(table_count):
        start = 44 + index * 20
        tag, offset, compressed_size, original_size, checksum = struct.unpack(
            ">4sIIII", woff[start : start + 20]
        )
        data = woff[offset : offset + compressed_size]
        if compressed_size < original_size:
            data = zlib.decompress(data)
        if len(data) != original_size:
            raise ValueError(f"Invalid WOFF table {tag!r} in {source}")
        tables.append((tag, checksum, data))

    tables.sort(key=lambda table: table[0])
    power = 2 ** int(math.log2(table_count))
    search_range = power * 16
    sfnt = bytearray(
        struct.pack(">IHHHH", flavor, table_count, search_range, int(math.log2(power)), table_count * 16 - search_range)
    )
    table_records = []
    table_data = bytearray()
    first_table_offset = 12 + table_count * 16

    for tag, checksum, data in tables:
        offset = first_table_offset + len(table_data)
        table_records.append(struct.pack(">4sIII", tag, checksum, offset, len(data)))
        table_data.extend(data)
        table_data.extend(b"\0" * (-len(data) % 4))

    sfnt.extend(b"".join(table_records))
    sfnt.extend(table_data)

    head_index = next(index for index, table in enumerate(tables) if table[0] == b"head")
    head_record = 12 + head_index * 16
    head_offset = struct.unpack(">I", sfnt[head_record + 8 : head_record + 12])[0]
    sfnt[head_offset + 8 : head_offset + 12] = b"\0" * 4
    checksum = sum(
        int.from_bytes(sfnt[offset : offset + 4].ljust(4, b"\0"), "big")
        for offset in range(0, len(sfnt), 4)
    ) & 0xFFFFFFFF
    sfnt[head_offset + 8 : head_offset + 12] = ((0xB1B0AFBA - checksum) & 0xFFFFFFFF).to_bytes(4, "big")
    return bytes(sfnt)


def main() -> None:
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for output_name, (family, input_name) in FONTS.items():
        source = ROOT / "node_modules" / "@fontsource" / family / "files" / input_name
        (OUTPUT / output_name).write_bytes(convert_woff(source))
    license_text = (ROOT / "node_modules/@fontsource/roboto/LICENSE").read_text()
    (OUTPUT / "OFL.txt").write_text(license_text)


if __name__ == "__main__":
    main()
