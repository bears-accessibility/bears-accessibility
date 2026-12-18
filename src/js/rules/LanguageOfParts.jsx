/**
 * R4 – Language of parts (WCAG 3.1.2) and page language sanity check (3.1.1).
 *
 * With AI:    batch audit returns exact substrings + BCP 47 tags.
 * Without AI: the local detector's sentence-level hints are offered directly.
 * Fix: wrap the passage in <span lang="xx" class="bears-lang"> in the block data.
 */
import { useState } from "@wordpress/element";
import { __, sprintf } from "@wordpress/i18n";
import { Button, Notice, TextControl } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import HighlightBlock from "../HighlightBlock";
import ApplyButton from "../ApplyButton";
import { aiIcon } from "../ai/AiButton";
import { dismissKey, getFreshResult, STORE } from "../audit/store";
import { languageItemId } from "../audit/collectors";
import { contentLanguage, contentLanguageInfo, findForeignSegments, languageName, primary, toBcp47, trimQuotes } from "../core/language";
import { wrapLanguage } from "../core/edit";
import { isAiAvailable, settings, SEVERITY } from "../core/settings";
import { getRichTextLocations, hash, parseHtml, toPlainText } from "../core/text";

const FixComponent = ({ block, iframeBody, path, span, itemId, itemHash }) => {
  const [lang, setLang] = useState(span.lang);
  const [failed, setFailed] = useState(false);
  const { updateBlockAttributes } = useDispatch("core/block-editor");
  const { dismiss } = useDispatch(STORE);
  const spanKey = `${itemId}#${hash(span.text)}`;

  return (
    <div>
      {span.reason && <p className="bears-ai-reason">{span.reason}</p>}
      <TextControl
        label={__("Which language is it?", "bears-accessibility")}
        help={__("Language code, e.g. en = English, de = German, la = Latin.", "bears-accessibility")}
        value={lang}
        onChange={setLang}
      />
      {failed && (
        <Notice spokenMessage="" status="warning" isDismissible={false}>
          {__("The passage could not be marked automatically (the text changed or spans several formats). Select it and add the language manually.", "bears-accessibility")}
        </Notice>
      )}
      <ApplyButton
        disabled={!/^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{2,8})*$/.test(lang)}
        hint={__("Enter a valid language code, e.g. en.", "bears-accessibility")}
        onClick={() => {
          const attrs = wrapLanguage(block, path, span.text, lang);
          if (!attrs) {
            setFailed(true);
            return false;
          }
          updateBlockAttributes(block.clientId, attrs);
          HighlightBlock(block, iframeBody, false);
        }}
      />
      <Button variant="tertiary" onClick={() => dismiss(dismissKey("language", spanKey, itemHash), span.text)}>
        {__("This is not a problem here", "bears-accessibility")}
      </Button>
    </div>
  );
};

/** Text already inside an element with a lang attribute. */
const alreadyMarked = (html, text) =>
  Array.from(parseHtml(html).querySelectorAll("[lang]")).some((el) =>
    el.textContent.replace(/\s+/g, " ").includes(text.replace(/\s+/g, " ")),
  );

const WHY = __(
  "Screen readers switch pronunciation based on the lang attribute. Without it, a passage in another language is read with the page language's rules and becomes hard to understand.",
  "bears-accessibility",
);

const LanguageOfParts = (block, iframeBody, ctx) => {
  const problems = [];
  for (const { path, html } of getRichTextLocations(block)) {
    const text = toPlainText(html);
    if (text.length < 20) continue;
    const id = languageItemId(block, path);
    const itemHash = hash(text);

    let spans;
    if (isAiAvailable()) {
      spans = getFreshResult(ctx.audit, "language", id, itemHash)?.spans || [];
    } else {
      spans = findForeignSegments(text, contentLanguage(ctx.doc.docText()));
    }

    for (const raw of spans) {
      const span = { ...raw, text: trimQuotes(raw.text) };
      if (!span.text) continue;
      const spanKey = `${id}#${hash(span.text)}`;
      if (ctx.audit.dismissed[dismissKey("language", spanKey, itemHash)]) continue;
      if (alreadyMarked(html, span.text)) continue;
      problems.push({
        key: `LanguageOfParts:${spanKey}`,
        source: isAiAvailable() ? "ai" : "rule",
        severity: SEVERITY.SUGGESTION,
        what: sprintf(
          /* translators: 1: passage, 2: language code */
          __("This passage seems to be in another language (%2$s): “%1$s”", "bears-accessibility"),
          span.text.length > 60 ? `${span.text.slice(0, 57)}…` : span.text,
          languageName(span.lang),
        ),
        why: WHY,
        fixComponent: (
          <FixComponent
            block={block}
            iframeBody={iframeBody}
            path={path}
            span={span}
            itemId={id}
            itemHash={itemHash}
          />
        ),
        block,
      });
    }
  }
  return problems;
};
LanguageOfParts.usesContext = true;

/**
 * Reported once (on the first block): the configured site/post language
 * differs from the language the content is actually written in. Every
 * AI-generated text uses this language, so it must be right.
 */

const PageLanguageFix = ({ detectedName, hash }) => {
  const { dismiss } = useDispatch(STORE);
  return (
    <div>
      <p>
        {sprintf(
          /* translators: %s: language name, e.g. Hungarian */
          __("If the entire website is in %s, change the site language.", "bears-accessibility"),
          detectedName,
        )}
      </p>
      {settings.ai.canManage && settings.generalSettingsUrl ? (
        <Button variant="primary" className="btn-apply" href={settings.generalSettingsUrl} target="_blank" __next40pxDefaultSize>
          {__("Open site language settings", "bears-accessibility")}
          <span className="screen-reader-text">{__("(opens in a new tab)", "bears-accessibility")}</span>
          <span aria-hidden="true"> ↗</span>
        </Button>
      ) : (
        <p className="bears-ai-reason">
          {__("Ask your site administrator to change the site language.", "bears-accessibility")}
        </p>
      )}
      <details className="bears-fix-more">
        <summary>
          {sprintf(
            /* translators: %s: language name, e.g. Hungarian */
            __("Only this post is in %s?", "bears-accessibility"),
            detectedName,
          )}
        </summary>
        <p>
          {__("If only this post is in another language on purpose, a multilingual plugin (e.g. Polylang) can set the language per post.", "bears-accessibility")}
        </p>
      </details>
      {isAiAvailable() && (
        <p className="bears-fix-foot">
          {aiIcon}
          {sprintf(
            /* translators: %s: language name, e.g. Hungarian */
            __("BEARS writes its suggestions in %s.", "bears-accessibility"),
            detectedName,
          )}
        </p>
      )}
      <ReviewedLike onClick={() => dismiss(dismissKey("page-language", "page", hash), detectedName)} />
    </div>
  );
};

const ReviewedLike = ({ onClick }) => (
  <Button variant="tertiary" onClick={onClick}>
    {__("This is not a problem here", "bears-accessibility")}
  </Button>
);

export const PageLanguage = (block, iframeBody, ctx) => {
  if (block !== ctx.doc.allBlocks[0]) return null;
  const info = contentLanguageInfo(ctx.doc.docText());
  if (!info.overridden) return null;
  const page = info.page;
  const detected = { lang: info.detected };

  const hash = `${primary(page)}>${detected.lang}`;
  if (ctx.audit.dismissed[dismissKey("page-language", "page", hash)]) return null;

  const pageName = languageName(page);
  const detectedName = languageName(detected.lang);

  return {
    key: "PageLanguage",
    severity: SEVERITY.WARNING,
    title: __("Site and content languages differ", "bears-accessibility"),
    facts: [
      [__("Site language", "bears-accessibility"), pageName],
      [__("Content language", "bears-accessibility"), detectedName],
    ],
    what: "",
    why: __(
      "The page language is announced to screen readers and is also the language BEARS uses for generated text alternatives. Check Settings → General → Site Language, or the post language in your multilingual plugin.",
      "bears-accessibility",
    ),
    fixComponent: <PageLanguageFix detectedName={detectedName} hash={hash} />,
    block,
  };
};
PageLanguage.usesContext = true;

export default LanguageOfParts;
