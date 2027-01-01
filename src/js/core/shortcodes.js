/** Reading the shortcodes of a Classic block. */

const truthy = (value) => /^(on|1|true|yes)$/i.test(value || "");

const attribute = (code, name) => {
  const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s\\]/]+))`, "i").exec(code);
  return m ? (m[1] ?? m[2] ?? m[3]) : null;
};

const codes = (html, tags) => String(html || "").match(new RegExp(`\\[(?:${tags})\\b[^\\]]*\\]`, "gi")) || [];

/**
 * [audio] / [video] shortcodes that start by themselves, with sound.
 *
 * Array.from, not spread: the older JavaScript reader of "wp i18n make-pot"
 * cannot parse the minified spread and then skips every string of the build.
 */
export const autoplayShortcodes = (html) =>
  Array.from(new Set(codes(html, "audio|video"))).filter(
    (code) => truthy(attribute(code, "autoplay")) && !(/^\[video/i.test(code) && truthy(attribute(code, "muted"))),
  );

export const withoutAutoplay = (code) => code.replace(/\sautoplay\s*=\s*(?:"[^"]*"|'[^']*'|[^\s\]/]+)/i, "");

/** The Media Library IDs of all [gallery ids="…"] shortcodes. */
export const galleryIds = (html) => [
  ...new Set(
    codes(html, "gallery")
      .flatMap((code) => String(attribute(code, "ids") || "").split(","))
      .map((id) => parseInt(id, 10))
      .filter(Boolean),
  ),
].slice(0, 40);
