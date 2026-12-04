"""마크다운 보고서 → HTML(맑은 고딕) → Chrome 헤드리스로 PDF. (Edge 헤드리스는 이 PC에서 안 된다.)
사용: python scripts/md2pdf.py 문서.md [더 많은 .md] — 같은 이름의 .pdf를 옆에 만든다.
다른 코드에서는 md_to_pdf(md_path, pdf_path)를 부른다. 한글 경로 문제를 피하려고 영문 임시 폴더에 만든 뒤 옮긴다."""
import html
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

CHROME_CANDIDATES = ("C:/Program Files/Google/Chrome/Application/chrome.exe",
                     "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe")
CSS = """
@page { size: A4; margin: 16mm 14mm; }
body { font-family: 'Malgun Gothic','맑은 고딕',sans-serif; font-size: 10.5pt; line-height: 1.55; color: #222; }
h1 { font-size: 18pt; border-bottom: 2px solid #333; padding-bottom: 4px; }
h2 { font-size: 14pt; margin-top: 18px; border-bottom: 1px solid #aaa; padding-bottom: 2px; }
h3 { font-size: 12pt; margin-top: 14px; }
h4 { font-size: 11pt; }
table { border-collapse: collapse; width: 100%; margin: 8px 0; font-size: 9pt; page-break-inside: auto; }
th, td { border: 1px solid #999; padding: 3px 5px; vertical-align: top; word-break: break-word; }
th { background: #eee; }
tr { page-break-inside: avoid; }
code { font-family: Consolas, monospace; background: #f3f3f3; padding: 0 2px; font-size: 9pt; }
blockquote { border-left: 3px solid #999; margin: 6px 0; padding: 2px 10px; color: #444; background: #fafafa; }
a { color: #1a4fa0; text-decoration: none; word-break: break-all; }
ul, ol { margin: 4px 0 4px 18px; padding: 0; }
li { margin: 1px 0; }
hr { border: 0; border-top: 1px solid #ccc; }
"""


def inline(t: str) -> str:
    codes = []
    t = re.sub(r"`([^`]+)`", lambda m: codes.append(m.group(1)) or f"\0{len(codes)-1}\0", t)
    t = html.escape(t, quote=False)
    t = re.sub(r"\[([^\]]+)\]\(([^)\s]+)\)", r'<a href="\2">\1</a>', t)
    t = re.sub(r"(?<![\"=>])(https?://[^\s<)]+)", r'<a href="\1">\1</a>', t)
    t = re.sub(r"\*\*([^*]+)\*\*", r"<b>\1</b>", t)
    t = re.sub(r"(?<!\*)\*([^*\s][^*]*)\*(?!\*)", r"<i>\1</i>", t)
    return re.sub(r"\0(\d+)\0", lambda m: "<code>" + html.escape(codes[int(m.group(1))]) + "</code>", t)


def convert(md: str) -> str:
    lines = md.splitlines()
    out, i, para = [], 0, []
    lists = []  # stack of (indent, tag)

    def flush():
        nonlocal para
        if para:
            out.append("<p>" + inline(" ".join(para)) + "</p>")
            para = []

    def close_lists(to=0):
        while len(lists) > to:
            out.append(f"</{lists.pop()[1]}>")

    while i < len(lines):
        ln = lines[i]
        s = ln.strip()
        if not s:
            flush(); close_lists(); i += 1; continue
        if s.startswith("```"):
            flush(); close_lists()
            j = i + 1; buf = []
            while j < len(lines) and not lines[j].strip().startswith("```"):
                buf.append(lines[j]); j += 1
            out.append("<pre><code>" + html.escape("\n".join(buf)) + "</code></pre>")
            i = j + 1; continue
        m = re.match(r"^(#{1,6})\s+(.*)", s)
        if m:
            flush(); close_lists()
            n = len(m.group(1)); out.append(f"<h{n}>{inline(m.group(2))}</h{n}>"); i += 1; continue
        if re.match(r"^(-{3,}|\*{3,})$", s):
            flush(); close_lists(); out.append("<hr>"); i += 1; continue
        if s.startswith("|") and i + 1 < len(lines) and re.match(r"^\s*\|?\s*:?-{2,}", lines[i + 1]):
            flush(); close_lists()
            cells = lambda r: [c.strip() for c in r.strip().strip("|").split("|")]
            out.append("<table><thead><tr>" + "".join(f"<th>{inline(c)}</th>" for c in cells(s)) + "</tr></thead><tbody>")
            j = i + 2
            while j < len(lines) and lines[j].strip().startswith("|"):
                out.append("<tr>" + "".join(f"<td>{inline(c)}</td>" for c in cells(lines[j])) + "</tr>"); j += 1
            out.append("</tbody></table>"); i = j; continue
        if s.startswith(">"):
            flush(); close_lists()
            buf = []
            while i < len(lines) and lines[i].strip().startswith(">"):
                buf.append(lines[i].strip()[1:].strip()); i += 1
            out.append("<blockquote>" + inline(" ".join(buf)) + "</blockquote>"); continue
        m = re.match(r"^(\s*)([-*+]|\d+[.)])\s+(.*)", ln)
        if m:
            flush()
            ind = len(m.group(1).replace("\t", "    ")); tag = "ol" if m.group(2)[0].isdigit() else "ul"
            while lists and lists[-1][0] > ind:
                out.append(f"</{lists.pop()[1]}>")
            if not lists or lists[-1][0] < ind:
                lists.append((ind, tag)); out.append(f"<{tag}>")
            out.append(f"<li>{inline(m.group(3))}</li>"); i += 1; continue
        if lists and ln.startswith("  "):
            out[-1] = out[-1][:-5] + " " + inline(s) + "</li>"; i += 1; continue
        close_lists(); para.append(s); i += 1
    flush(); close_lists()
    return "\n".join(out)


def find_chrome() -> str:
    env = os.environ.get("CHROME_PATH")
    for c in ([env] if env else []) + list(CHROME_CANDIDATES):
        if c and Path(c).is_file():
            return c
    raise FileNotFoundError("Chrome을 찾지 못함(CHROME_PATH 환경 변수로 지정)")


def md_to_html(md: str, title: str = "report") -> str:
    return (f"<!doctype html><html lang='ko'><head><meta charset='utf-8'><title>{html.escape(title)}</title>"
            f"<style>{CSS}</style></head><body>{convert(md)}</body></html>")


def md_to_pdf(md_path, pdf_path, timeout: int = 180) -> Path:
    p, pdf = Path(md_path), Path(pdf_path)
    tmp = Path(tempfile.mkdtemp(prefix="md2pdf_"))
    try:
        h = tmp / "doc.html"
        h.write_text(md_to_html(p.read_text(encoding="utf-8"), p.stem), encoding="utf-8")
        out_pdf = tmp / "doc.pdf"
        subprocess.run([find_chrome(), "--headless=new", "--disable-gpu", f"--user-data-dir={tmp / 'prof'}", "--no-first-run",
                        "--no-pdf-header-footer", f"--print-to-pdf={out_pdf}", h.as_uri()],
                       check=True, capture_output=True, timeout=timeout)
        pdf.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(str(out_pdf), pdf)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    return pdf


if __name__ == "__main__":
    for a in sys.argv[1:]:
        out = md_to_pdf(a, Path(a).with_suffix(".pdf").resolve())
        print(out, out.stat().st_size)
