
#!/usr/bin/env python3
"""Build the public downloadable AQI app and light RPC kit from an explicit allowlist."""
import os
import re
import sys
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parent.parent
dest = Path(sys.argv[1]) if len(sys.argv) > 1 else root / "_site/dex/aqi-app-and-light-rpc.zip"
public = "https://kryptoweezy.github.io/aqi/"

files = {
    "README.txt": "dex/light-rpc/README.txt",
    "app/index.html": "dex/index.html",
    "app/style.css": "dex/style.css",
    "app/config.js": "dex/config.js",
    "app/app.js": "dex/app.js",
    "vault/index.html": "vault/index.html",
    "domains/aqi-banner.jpg": "domains/aqi-banner.jpg",
    "mystery/index.html": "mystery/index.html",
    "assets/transparency.js": "assets/transparency.js",
    "assets/vault-v1-seal.js": "assets/vault-v1-seal.js",
    "assets/transparency.css": "assets/transparency.css",
    "assets/mystery-emblem.svg": "assets/mystery-emblem.svg",
    "aqi.json": "aqi.json",
    "tokenlist.json": "tokenlist.json",
    "light-rpc/aqi-light-rpc.mjs": "dex/light-rpc/aqi-light-rpc.mjs",
    "light-rpc/start-rpc.sh": "dex/light-rpc/start-rpc.sh",
    "light-rpc/start-rpc.bat": "dex/light-rpc/start-rpc.bat",
}

links = {
    "../": "../app/index.html",
    "./": "./index.html",
    "../dex/": "../app/index.html",
    "../dex/style.css": "../app/style.css",
    "../dex/config.js": "../app/config.js",
    "../dex/app.js": "../app/app.js",
    "../vault/": "../vault/index.html",
    "../mystery/": "../mystery/index.html",
    "../ecosystem/#mystery": public + "ecosystem/#mystery",
    "../ecosystem/": public + "ecosystem/",
    "../#marketplace": public + "#marketplace",
    "../domains/": public + "domains/",
    "../newsletter/": public + "newsletter/",
    "../deploy/": public + "deploy/",
}

def read(src):
    p = root / src
    if p.is_symlink() or not p.is_file():
        raise SystemExit(f"Missing or unsafe bundle input: {src}")
    return p.read_bytes()

data = {}
for name, src in files.items():
    b = read(src)
    if name.endswith(".html"):
        text = b.decode("utf-8")
        text = re.sub(r'((?:href|src)=")([^"]*)(")', lambda m: m.group(1) + links.get(m.group(2), m.group(2)) + m.group(3), text)
        text = text.replace("this.src='./aqi-banner.jpg'", "this.src='../domains/aqi-banner.jpg'")
        text = text.replace("downloadAqiBundleZip('../dex/')", "downloadAqiBundleZip('../app/')")
        b = text.encode("utf-8")
    elif name == "app/app.js":
        text = b.decode("utf-8")
        # Keep the in-app download button working when this bundle is served locally.
        text = text.replace('basePrefix + "light-rpc/README.txt"', 'basePrefix + "../README.txt"')
        text = text.replace('basePrefix + "light-rpc/', 'basePrefix + "../light-rpc/')
        b = text.encode("utf-8")
    data[name] = b

# The archive is assembled only from the public files listed above.
for name, b in data.items():
    if re.search(r'zod' + r'iac', name, re.I):
        raise SystemExit("Refusing to publish a hidden-name archive entry")
    if name.endswith((".html", ".js", ".json", ".css", ".txt", ".mjs", ".sh", ".bat")):
        text = b.decode("utf-8")
        for line in text.splitlines():
            if re.search(r'zod' + r'iac', line, re.I):
                raise SystemExit(f"Refusing to publish unexpected hidden-name content in {name}")
        if re.search(r'-----BEGIN .*PRIVATE KEY', text):
            raise SystemExit(f"Refusing to publish potentially private content in {name}")
teaser = data["mystery/index.html"].decode("utf-8")
if "Mystery Mining Contract" not in teaser:
    raise SystemExit("Mystery teaser not recognized")

dest.parent.mkdir(parents=True, exist_ok=True)
with zipfile.ZipFile(dest, "w", compression=zipfile.ZIP_DEFLATED) as z:
    for name, b in data.items():
        info = zipfile.ZipInfo(name, date_time=(2027, 1, 1, 0, 0, 0))
        info.create_system = 3
        info.external_attr = ((0o100755 if name.endswith(".sh") else 0o100644) << 16)
        info.compress_type = zipfile.ZIP_DEFLATED
        z.writestr(info, b)
with zipfile.ZipFile(dest) as z:
    bad = z.testzip()
    if bad:
        raise SystemExit(f"Corrupt zip entry: {bad}")
print(f"Built {dest} ({dest.stat().st_size} bytes, {len(data)} files)")
