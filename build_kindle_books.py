#!/usr/bin/env python3
"""
Entre Voces — 4K Upscale & Kindle Create (.cbz / .pdf -> .kpf) Builder
Optimized for Apple Silicon M2 Mac (8 CPU cores, Metal GPU, 32 GB Unified Memory).

Reads `docs/data/series.json`, pairs each book's 4K cover with its 55 stories (705 pages),
upscales pages to 4K (3840px long edge) using either:
  1. `realesrgan-ncnn-vulkan` (Metal GPU AI super-resolution, if installed), or
  2. Multi-core Pillow Lanczos + UnsharpMask (8-core parallel CPU fallback).

Outputs clean .cbz (with ComicInfo.xml) and/or .pdf volumes ready to import into
Amazon Kindle Create (Comics/Manga project -> Export .kpf).
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.request
import zipfile
from concurrent.futures import ProcessPoolExecutor, as_completed
from pathlib import Path
from typing import Any, Literal
from xml.sax.saxutils import escape

try:
    from PIL import Image, ImageFilter
except ImportError:
    sys.exit("Pillow is required. Install with: pip3 install pillow")

TARGET_LONG_EDGE = 3840  # 4K vertical/long-edge target


def find_realesrgan() -> str | None:
    for candidate in ("realesrgan-ncnn-vulkan", "/opt/homebrew/bin/realesrgan-ncnn-vulkan"):
        found = shutil.which(candidate)
        if found:
            return found
    return None


def resolve_page_source(
    story: dict[str, Any],
    page_entry: str | dict[str, Any],
    docs_dir: Path,
    download_cache_dir: Path,
) -> Path | None:
    """Resolve a string path or dict page entry (l3-h*/l4-h* style) to a local image file."""
    if isinstance(page_entry, str):
        p = docs_dir / page_entry.lstrip("./")
        return p if p.exists() else None

    if not isinstance(page_entry, dict):
        return None

    story_id = story["id"]
    m = re.match(r"l(\d+)-", story_id)
    vol_folder = f"libro-{int(m.group(1)):02d}" if m else None
    page_num = page_entry.get("page")
    filename = page_entry.get("filename") or (f"p{int(page_num):02d}.jpg" if page_num is not None else None)

    # 1. Check local docs/comics/libro-XX/<story_id>/<filename>
    if vol_folder and filename:
        candidate = docs_dir / "comics" / vol_folder / story_id / filename
        if candidate.exists():
            return candidate
        # Try common alternate extensions if filename was inferred
        stem = Path(filename).stem
        for ext in (".jpg", ".jpeg", ".png", ".webp"):
            alt = docs_dir / "comics" / vol_folder / story_id / f"{stem}{ext}"
            if alt.exists():
                return alt

    # 2. Fallback: download from Google Drive / lh3 URL into local cache
    url = page_entry.get("url", "")
    file_id = page_entry.get("file_id")
    if not file_id and "drive.google.com/file/d/" in url:
        m_id = re.search(r"/d/([^/]+)", url)
        if m_id:
            file_id = m_id.group(1)

    dl_url = f"https://drive.google.com/uc?export=download&id={file_id}" if file_id else url
    if not dl_url:
        return None

    download_cache_dir.mkdir(parents=True, exist_ok=True)
    cache_name = f"{story_id}_{filename or 'page.jpg'}"
    cached_file = download_cache_dir / cache_name
    if cached_file.exists() and cached_file.stat().st_size > 0:
        return cached_file

    try:
        req = urllib.request.Request(dl_url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=30) as resp, open(cached_file, "wb") as out:
            shutil.copyfileobj(resp, out)
        if cached_file.stat().st_size > 0:
            return cached_file
    except Exception as exc:
        print(f"  [warn] Failed to download {dl_url}: {exc}")
        cached_file.unlink(missing_ok=True)
    return None


def upscale_lanczos_task(args: tuple[str, str, int, int]) -> tuple[str, bool, str]:
    src_path, dst_path, target_long_edge, jpeg_quality = args
    dst = Path(dst_path)
    if dst.exists() and dst.stat().st_size > 0:
        return dst_path, True, "cached"

    dst.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(src_path) as im:
        im = im.convert("RGB")
        w, h = im.size
        long_edge = max(w, h)
        if long_edge < target_long_edge:
            scale = target_long_edge / float(long_edge)
            new_size = (round(w * scale), round(h * scale))
            im = im.resize(new_size, Image.Resampling.LANCZOS)
            im = im.filter(ImageFilter.UnsharpMask(radius=1.1, percent=55, threshold=2))
        im.save(dst, "JPEG", quality=jpeg_quality, optimize=True, progressive=True)
    return dst_path, True, "upscaled"


def upscale_with_realesrgan_batch(
    realesrgan_bin: str,
    jobs: list[tuple[Path, Path]],
    temp_dir: Path,
    target_long_edge: int,
    jpeg_quality: int,
    workers: int,
) -> None:
    pending = [(src, dst) for src, dst in jobs if not (dst.exists() and dst.stat().st_size > 0)]
    if not pending:
        return

    raw_in = temp_dir / "realesrgan_in"
    raw_out = temp_dir / "realesrgan_out"
    shutil.rmtree(raw_in, ignore_errors=True)
    shutil.rmtree(raw_out, ignore_errors=True)
    raw_in.mkdir(parents=True, exist_ok=True)
    raw_out.mkdir(parents=True, exist_ok=True)

    map_idx: dict[str, Path] = {}
    for idx, (src, dst) in enumerate(pending):
        name = f"page_{idx:05d}.jpg"
        link_path = raw_in / name
        try:
            os.symlink(src.resolve(), link_path)
        except OSError:
            shutil.copy2(src, link_path)
        map_idx[f"page_{idx:05d}.png"] = dst

    cmd = [
        realesrgan_bin,
        "-i", str(raw_in),
        "-o", str(raw_out),
        "-n", "realesrgan-x4plus-anime",
        "-s", "4",
        "-t", "0",
        "-j", "2:2:2",
        "-f", "png",
    ]
    print(f"  Running Metal GPU super-resolution on {len(pending)} pages...")
    subprocess.run(cmd, check=True)

    finalize_args = [
        (str(raw_out / png_name), str(dst), target_long_edge, jpeg_quality)
        for png_name, dst in map_idx.items()
    ]
    with ProcessPoolExecutor(max_workers=workers) as pool:
        for _ in pool.map(_finalize_png_to_4k_jpg, finalize_args, chunksize=8):
            pass

    shutil.rmtree(raw_in, ignore_errors=True)
    shutil.rmtree(raw_out, ignore_errors=True)


def _finalize_png_to_4k_jpg(args: tuple[str, str, int, int]) -> None:
    png_path, dst_path, target_long_edge, jpeg_quality = args
    dst = Path(dst_path)
    dst.parent.mkdir(parents=True, exist_ok=True)
    with Image.open(png_path) as im:
        im = im.convert("RGB")
        w, h = im.size
        long_edge = max(w, h)
        if long_edge != target_long_edge:
            scale = target_long_edge / float(long_edge)
            im = im.resize((round(w * scale), round(h * scale)), Image.Resampling.LANCZOS)
        im.save(dst, "JPEG", quality=jpeg_quality, optimize=True, progressive=True)


def build_comic_info_xml(book: dict, page_count: int) -> str:
    title = escape(f"Entre Voces · Libro {book['number']}: {book['title']}")
    summary = escape(book.get("summary") or book.get("premise") or "")
    subtitle = escape(book.get("subtitle") or "")
    return f"""<?xml version="1.0" encoding="utf-8"?>
<ComicInfo xmlns:xsd="http://www.w3.org/2001/XMLSchema" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <Title>{title}</Title>
  <Series>Entre Voces</Series>
  <Number>{book['number']}</Number>
  <Volume>{book['number']}</Volume>
  <Summary>{subtitle} — {summary}</Summary>
  <PageCount>{page_count}</PageCount>
  <LanguageISO>es</LanguageISO>
  <Manga>No</Manga>
</ComicInfo>
"""


def write_cbz(pages: list[Path], out_cbz: Path, book: dict) -> None:
    out_cbz.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out_cbz, "w", compression=zipfile.ZIP_STORED) as zf:
        zf.writestr("ComicInfo.xml", build_comic_info_xml(book, len(pages)))
        for p in pages:
            zf.write(p, arcname=p.name)


def write_pdf(pages: list[Path], out_pdf: Path) -> None:
    out_pdf.parent.mkdir(parents=True, exist_ok=True)
    try:
        import img2pdf
        with open(out_pdf, "wb") as f:
            f.write(img2pdf.convert([str(p) for p in pages]))
        return
    except ImportError:
        pass

    if not pages:
        return
    first = Image.open(pages[0]).convert("RGB")
    rest = [Image.open(p).convert("RGB") for p in pages[1:]]
    first.save(out_pdf, "PDF", resolution=300.0, save_all=True, append_images=rest)
    first.close()
    for im in rest:
        im.close()


def process_book(
    book: dict,
    docs_dir: Path,
    out_dir: Path,
    cache_dir: Path,
    backend: Literal["realesrgan", "lanczos"],
    realesrgan_bin: str | None,
    fmt: Literal["cbz", "pdf", "both"],
    target_long_edge: int,
    jpeg_quality: int,
    workers: int,
) -> None:
    book_id = book["id"]
    print(f"\n=== Libro {book['number']}: {book['title']} ({len(book['stories'])} stories) ===")
    t0 = time.time()

    book_cache = cache_dir / book_id
    book_cache.mkdir(parents=True, exist_ok=True)
    download_cache = cache_dir / "_downloads"

    jobs: list[tuple[Path, Path]] = []
    ordered_pages: list[Path] = []

    cover_rel = book.get("cover", f"./covers/{book_id}-cover-4k.jpg").lstrip("./")
    cover_src = docs_dir / cover_rel
    if cover_src.exists():
        cover_dst = book_cache / "0000_cover.jpg"
        jobs.append((cover_src, cover_dst))
        ordered_pages.append(cover_dst)
    else:
        print(f"  [warn] Cover not found at {cover_src}")

    page_idx = 1
    missing = 0
    for story in book["stories"]:
        for page_entry in story.get("pages", []):
            src = resolve_page_source(story, page_entry, docs_dir, download_cache)
            if src is None:
                missing += 1
                continue
            dst = book_cache / f"{page_idx:04d}_{story['id']}_{src.name}"
            jobs.append((src, dst))
            ordered_pages.append(dst)
            page_idx += 1

    if missing:
        print(f"  [warn] {missing} missing page image(s) skipped")

    if backend == "realesrgan" and realesrgan_bin:
        upscale_with_realesrgan_batch(
            realesrgan_bin=realesrgan_bin,
            jobs=jobs,
            temp_dir=cache_dir / f"_tmp_{book_id}",
            target_long_edge=target_long_edge,
            jpeg_quality=jpeg_quality,
            workers=workers,
        )
    else:
        task_args = [(str(s), str(d), target_long_edge, jpeg_quality) for s, d in jobs]
        done = 0
        with ProcessPoolExecutor(max_workers=workers) as pool:
            futures = [pool.submit(upscale_lanczos_task, a) for a in task_args]
            for fut in as_completed(futures):
                fut.result()
                done += 1
                if done % 100 == 0 or done == len(task_args):
                    print(f"  Upscaled {done}/{len(task_args)} pages...")

    base_name = f"entre-voces-{book_id}"
    if fmt in ("cbz", "both"):
        cbz_path = out_dir / f"{base_name}.cbz"
        write_cbz(ordered_pages, cbz_path, book)
        size_mb = cbz_path.stat().st_size / (1024 * 1024)
        print(f"  -> Wrote {cbz_path} ({size_mb:.1f} MB)")

    if fmt in ("pdf", "both"):
        pdf_path = out_dir / f"{base_name}.pdf"
        write_pdf(ordered_pages, pdf_path)
        size_mb = pdf_path.stat().st_size / (1024 * 1024)
        print(f"  -> Wrote {pdf_path} ({size_mb:.1f} MB)")

    print(f"  Finished {book_id} in {time.time() - t0:.1f}s")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Upscale Entre Voces books to 4K and build Kindle Create (.cbz / .pdf) volumes."
    )
    parser.add_argument(
        "--voces-dir",
        type=Path,
        default=Path("."),
        help="Path to the synced voces/ root folder (default: current directory).",
    )
    parser.add_argument(
        "--out-dir",
        type=Path,
        default=None,
        help="Output folder for .cbz/.pdf volumes (default: <voces-dir>/kindle_ready).",
    )
    parser.add_argument(
        "--format",
        choices=("cbz", "pdf", "both"),
        default="cbz",
        help="Output container format for Kindle Create import (default: cbz).",
    )
    parser.add_argument(
        "--backend",
        choices=("auto", "realesrgan", "lanczos"),
        default="auto",
        help="Upscaler backend (default: auto -> Metal GPU realesrgan if installed, else 8-core Lanczos).",
    )
    parser.add_argument(
        "--long-edge",
        type=int,
        default=TARGET_LONG_EDGE,
        help="Target 4K long-edge pixels (default: 3840).",
    )
    parser.add_argument(
        "--quality",
        type=int,
        default=88,
        help="JPEG quality 1-95 (default: 88; lower to 80-84 if a volume exceeds KDP's 650 MB limit).",
    )
    parser.add_argument(
        "--workers",
        type=int,
        default=min(8, os.cpu_count() or 8),
        help="Parallel CPU workers for M2 Mac (default: 8).",
    )
    args = parser.parse_args()

    docs_dir = args.voces_dir.resolve() / "docs"
    series_path = docs_dir / "data" / "series.json"
    if not series_path.exists():
        sys.exit(f"Could not find {series_path}. Pass --voces-dir /path/to/voces")

    out_dir = (args.out_dir or (args.voces_dir.resolve() / "kindle_ready")).resolve()
    cache_dir = out_dir / "_cache_4k"

    realesrgan_bin = find_realesrgan()
    if args.backend == "auto":
        backend: Literal["realesrgan", "lanczos"] = "realesrgan" if realesrgan_bin else "lanczos"
    else:
        backend = args.backend  # type: ignore[assignment]
        if backend == "realesrgan" and not realesrgan_bin:
            sys.exit("realesrgan-ncnn-vulkan not found in PATH. Use --backend lanczos or install the macOS binary.")

    print(f"Backend: {backend} | Workers: {args.workers} | Target: {args.long_edge}px | Quality: {args.quality}")
    with open(series_path, "r", encoding="utf-8") as f:
        series = json.load(f)

    for book in series["books"]:
        process_book(
            book=book,
            docs_dir=docs_dir,
            out_dir=out_dir,
            cache_dir=cache_dir,
            backend=backend,
            realesrgan_bin=realesrgan_bin,
            fmt=args.format,
            target_long_edge=args.long_edge,
            jpeg_quality=args.quality,
            workers=args.workers,
        )

    print("\nAll 3 volumes ready! Open Amazon Kindle Create -> New Project -> Comics -> import each .cbz/.pdf -> Export .kpf.")


if __name__ == "__main__":
    main()