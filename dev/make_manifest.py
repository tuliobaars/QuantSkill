"""Write MANIFEST.tsv (path, bytes, md5) for every file tracked by git, for dev/verify_files.R.

    python3 dev/make_manifest.py        # run after committing; the manifest itself is not listed
"""
import hashlib, subprocess
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
files = [f for f in subprocess.run(["git", "ls-files"], cwd=ROOT, capture_output=True, text=True, check=True).stdout.splitlines()
         if f != "MANIFEST.tsv" and (ROOT / f).is_file()]
with open(ROOT / "MANIFEST.tsv", "w", encoding="utf-8", newline="\n") as fh:
    fh.write("path\tbytes\tmd5\n")
    for f in sorted(files):
        b = (ROOT / f).read_bytes()
        fh.write(f"{f}\t{len(b)}\t{hashlib.md5(b).hexdigest()}\n")
print(f"MANIFEST.tsv: {len(files)} files")
