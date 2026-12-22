/**
 * Choose a language by name (in the interface language), not by code. The
 * suggested language comes first; "Other language…" opens a code field for
 * anything not in the list.
 */
import { useState } from "@wordpress/element";
import { __ } from "@wordpress/i18n";
import { SelectControl, TextControl } from "@wordpress/components";
import { languageName, primary } from "./core/language";

const COMMON = ["en", "de", "fr", "es", "it", "hu", "pl", "cs", "sk", "ro", "hr", "sr", "sl", "nl", "pt", "sv", "da", "fi", "el", "ru", "uk", "tr", "la"];
const OTHER = "__other";

const cap = (s) => (s ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : s);

export const isLanguageCode = (code) => /^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/.test(code || "");

const LanguagePicker = ({ value, onChange, suggested, label }) => {
  const first = primary(suggested || value || "");
  const known = (code) => COMMON.includes(primary(code));
  const [other, setOther] = useState(!!value && !known(value));

  const names = COMMON.filter((c) => c !== first)
    .map((c) => ({ value: c, label: cap(languageName(c)) }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const options = [
    ...(first ? [{ value: first, label: cap(languageName(first)) }] : [{ value: "", label: __("Choose a language", "bears-accessibility") }]),
    ...names,
    { value: OTHER, label: __("Other language…", "bears-accessibility") },
  ];

  return (
    <>
      <SelectControl
        label={label}
        value={other ? OTHER : primary(value || "")}
        options={options}
        onChange={(v) => {
          if (v === OTHER) {
            setOther(true);
            onChange("");
          } else {
            setOther(false);
            onChange(v);
          }
        }}
        __next40pxDefaultSize
        __nextHasNoMarginBottom
      />
      {other && (
        <TextControl
          label={__("Type the language code:", "bears-accessibility")}
          help={__("For example: la = Latin, eo = Esperanto, ja = Japanese.", "bears-accessibility")}
          value={value}
          onChange={onChange}
          __next40pxDefaultSize
          __nextHasNoMarginBottom
        />
      )}
    </>
  );
};

export default LanguagePicker;
