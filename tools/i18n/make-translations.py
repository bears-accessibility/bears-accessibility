"""
Extracts translatable strings (JS + PHP, text domain bears-accessibility) and
builds languages/bears-accessibility-<locale>.{po,mo,json} for every locale:
hu_HU (hu_HU.py) and de_DE (de_DE.py). de_DE_formal gets the same files as
de_DE until a formal translation exists, so formal sites are not left in English.

Usage (from the plugin root):  python3 tools/i18n/make-translations.py
Requires: pip install polib
Fails with a list of strings that still need a translation.
"""
import glob, hashlib, json, os, re, sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
sys.path.insert(0, HERE)
from hu_HU import HU  # noqa: E402
from de_DE import DE  # noqa: E402

# locale -> (translations, language name for messages, extra locales that reuse the files)
LOCALES = {"hu_HU": (HU, "Hungarian", []), "de_DE": (DE, "German", ["de_DE_formal"])}

JS_RE = re.compile(r'\b__\(\s*"((?:[^"\\]|\\.)*)"\s*,\s*"bears-accessibility"\s*,?\s*\)', re.S)
JS_N_RE = re.compile(r'\b_n\(\s*"((?:[^"\\]|\\.)*)"\s*,\s*"((?:[^"\\]|\\.)*)"\s*,[^,]+,\s*"bears-accessibility"\s*,?\s*\)', re.S)
PHP_RE = re.compile(r"\b(?:__|esc_html__|esc_html_e|esc_attr__|esc_attr_e|_e)\(\s*'((?:[^'\\]|\\.)*)'\s*,\s*'bears-accessibility'\s*\)", re.S)
HEADER_RE = re.compile(r"^(Plugin Name|Description|Author|Author URI):\s*(.+?)\s*$", re.M)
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
    # WordPress translates these plugin header fields on the Plugins screen.
    header = open(os.path.join(ROOT, "bears-accessibility.php"), encoding="utf-8").read().split("*/", 1)[0]
    for m in HEADER_RE.finditer(header):
        php[m.group(2)] = None
    return list(js), list(php)


def po_quote(s):
    return '"' + s.replace("\\", "\\\\").replace('"', '\\"').replace("\n", "\\n") + '"'


def build(js, php, locale, table, out):
    messages = {"": {"domain": "messages", "lang": locale, "plural-forms": PLURAL_FORMS}}
    for s in js:
        messages[s[0] if isinstance(s, tuple) else s] = list(table[s]) if isinstance(s, tuple) else [table[s]]
    md5 = hashlib.md5(b"build/index.js").hexdigest()
    with open(os.path.join(out, f"bears-accessibility-{locale}-{md5}.json"), "w", encoding="utf-8") as fh:
        json.dump({"domain": "messages", "locale_data": {"messages": messages}}, fh, ensure_ascii=False)

    lines = ['msgid ""', 'msgstr ""', f'"Language: {locale}\\n"', '"MIME-Version: 1.0\\n"',
             '"Content-Type: text/plain; charset=UTF-8\\n"', '"Content-Transfer-Encoding: 8bit\\n"',
             f'"Plural-Forms: {PLURAL_FORMS}\\n"', '"X-Domain: bears-accessibility\\n"', ""]
    seen = set()
    for s in php + js:
        if s in seen:
            continue
        seen.add(s)
        if isinstance(s, tuple):
            t = table[s]
            lines += [f"msgid {po_quote(s[0])}", f"msgid_plural {po_quote(s[1])}",
                      f"msgstr[0] {po_quote(t[0])}", f"msgstr[1] {po_quote(t[1])}", ""]
        else:
            lines += [f"msgid {po_quote(s)}", f"msgstr {po_quote(table[s])}", ""]
    po_path = os.path.join(out, f"bears-accessibility-{locale}.po")
    open(po_path, "w", encoding="utf-8").write("\n".join(lines))

    import polib
    polib.pofile(po_path).save_as_mofile(po_path[:-3] + ".mo")
    return len(seen)


def main():
    js, php = extract()
    failed = False
    for locale, (table, name, _) in LOCALES.items():
        missing = [s for s in js + php if s not in table]
        if missing:
            failed = True
            print(f"Missing {name} translations ({locale}):")
            for s in missing:
                print("  ", s)
    if failed:
        sys.exit(1)

    out = os.path.join(ROOT, "languages")
    os.makedirs(out, exist_ok=True)
    for locale, (table, _, aliases) in LOCALES.items():
        count = build(js, php, locale, table, out)
        for alias in aliases:
            build(js, php, alias, table, out)
        print(f"OK: {locale}{' + ' + ', '.join(aliases) if aliases else ''}: {count} strings -> languages/")


if __name__ == "__main__":
    main()
