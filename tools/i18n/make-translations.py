"""
Extracts translatable strings (JS + PHP, text domain bears-accessibility) and
builds languages/bears-accessibility-hu_HU.{po,mo,json} from hu_HU.py.

Usage (from the plugin root):  python3 tools/i18n/make-translations.py
Requires: pip install polib
Fails with a list of strings that still need a Hungarian translation.
"""
import glob, hashlib, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, HERE)
from hu_HU import HU  # noqa: E402

JS_RE = re.compile(r'\b__\(\s*"((?:[^"\\]|\\.)*)"\s*,\s*"bears-accessibility"\s*,?\s*\)', re.S)
JS_N_RE = re.compile(r'\b_n\(\s*"((?:[^"\\]|\\.)*)"\s*,\s*"((?:[^"\\]|\\.)*)"\s*,[^,]+,\s*"bears-accessibility"\s*,?\s*\)', re.S)
PHP_RE = re.compile(r"\b(?:__|esc_html__|esc_html_e|esc_attr__|esc_attr_e|_e)\(\s*'((?:[^'\\]|\\.)*)'\s*,\s*'bears-accessibility'\s*\)", re.S)
PLURAL_FORMS = "nplurals=2; plural=(n != 1);"


def unescape(s, quote):
    return s.replace("\\" + quote, quote).replace("\\n", "\n")


def extract():
    js, php = {}, {}
    for f in glob.glob(os.path.join(ROOT, "src", "**", "*.js*"), recursive=True):
        if "__tests__" in f:
            continue
        text = open(f, encoding="utf-8").read()
        for m in JS_RE.finditer(text):
            js[unescape(m.group(1), '"')] = None
        for m in JS_N_RE.finditer(text):
            js[(unescape(m.group(1), '"'), unescape(m.group(2), '"'))] = None
    for f in [os.path.join(ROOT, "bears-accessibility.php")] + glob.glob(os.path.join(ROOT, "includes", "**", "*.php"), recursive=True):
        for m in PHP_RE.finditer(open(f, encoding="utf-8").read()):
            php[unescape(m.group(1), "'")] = None
    return list(js), list(php)


def po_quote(s):
    return '"' + s.replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\n") + '"'


def main():
    js, php = extract()
    missing = [s for s in js + php if s not in HU]
    if missing:
        print("Missing Hungarian translations:")
        for s in missing:
            print("  ", s)
        sys.exit(1)

    out = os.path.join(ROOT, "languages")
    os.makedirs(out, exist_ok=True)

    messages = {"": {"domain": "messages", "lang": "hu_HU", "plural-forms": PLURAL_FORMS}}
    for s in js:
        messages[s[0] if isinstance(s, tuple) else s] = list(HU[s]) if isinstance(s, tuple) else [HU[s]]
    md5 = hashlib.md5(b"build/index.js").hexdigest()
    with open(os.path.join(out, f"bears-accessibility-hu_HU-{md5}.json"), "w", encoding="utf-8") as fh:
        json.dump({"domain": "messages", "locale_data": {"messages": messages}}, fh, ensure_ascii=False)

    lines = ['msgid ""', 'msgstr ""', '"Language: hu_HU\\n"', '"MIME-Version: 1.0\\n"',
             '"Content-Type: text/plain; charset=UTF-8\\n"', '"Content-Transfer-Encoding: 8bit\\n"',
             f'"Plural-Forms: {PLURAL_FORMS}\\n"', '"X-Domain: bears-accessibility\\n"', ""]
    seen = set()
    for s in php + js:
        if s in seen:
            continue
        seen.add(s)
        if isinstance(s, tuple):
            t = HU[s]
            lines += [f"msgid {po_quote(s[0])}", f"msgid_plural {po_quote(s[1])}",
                      f"msgstr[0] {po_quote(t[0])}", f"msgstr[1] {po_quote(t[1])}", ""]
        else:
            lines += [f"msgid {po_quote(s)}", f"msgstr {po_quote(HU[s])}", ""]
    po_path = os.path.join(out, "bears-accessibility-hu_HU.po")
    open(po_path, "w", encoding="utf-8").write("\n".join(lines))

    import polib
    polib.pofile(po_path).save_as_mofile(po_path[:-3] + ".mo")
    print(f"OK: {len(seen)} strings -> languages/")


if __name__ == "__main__":
    main()
