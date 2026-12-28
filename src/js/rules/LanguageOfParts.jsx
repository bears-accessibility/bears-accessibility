/**
 * R4 – Language of parts (WCAG 3.1.2) and page language sanity check (3.1.1).
 *
 * With AI:    batch audit returns exact substrings + BCP 47 tags.
 * Without AI: the local detector's sentence-level hints are offered directly.
 * Fix: wrap the passage in <span lang="xx" class="bears-lang"> in the block data.
 */
import { useState } from "@wordpress/element";
import { __, sprintf } from "@wordpress/i18n";
import { Button, Notice } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import HighlightBlock from "../HighlightBlock";
import ApplyButton from "../ApplyButton";
import More from "../More";
import LanguagePicker, { isLanguageCode } from "../LanguagePicker";
import { aiIcon } from "../ai/AiButton";
import { NotProblem } from "../notProblemWhen";
import { dismissKey, getFreshResult, STORE } from "../audit/store";
import { languageItemId } from "../audit/collectors";
import { contentLanguage, contentLanguageInfo, findForeignSegments, languageName, primary, toBcp47, trimQuotes } from "../core/language";
import { allMarkedAs, markAllLanguage, wrapLanguage } from "../core/edit";
import { isAiAvailable, settings, SEVERITY } from "../core/settings";
import { getRichTextLocations, hash, parseHtml, toPlainText } from "../core/text";
import { useBlockActions } from "../core/blockActions";

const FixComponent = ({ block, iframeBody, path, span, itemId, itemHash }) => {
  const [lang, setLang] = useState(span.lang);
  const [failed, setFailed] = useState(false);
  const { updateBlockAttributes } = useBlockActions();
  const { dismiss } = useDispatch(STORE);
  const spanKey = `${itemId}#${hash(span.text)}`;

  return (
    <div>
      {span.reason && <p className="bears-ai-reason">{span.reason}</p>}
      <LanguagePicker
        label={__("Choose the language of the passage:", "bears-accessibility")}
        value={lang}
        suggested={span.lang}
        onChange={setLang}
      />
      {failed && (
        <Notice spokenMessage="" status="warning" isDismissible={false}>
          {__("The passage could not be marked automatically (the text changed or spans several formats). Select it and add the language manually.", "bears-accessibility")}
        </Notice>
      )}
      <ApplyButton
        disabled={!isLanguageCode(lang)}
        hint={__("Choose a language first.", "bears-accessibility")}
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
      <NotProblem kind="language:part" onClick={() => dismiss(dismissKey("language", spanKey, itemHash), span.text)} />
    </div>
  );
};

/**
 * Text already inside an element marked with its language. The innermost
 * marked element counts: a Hungarian sentence inside a post marked as
 * English as a whole still needs its own lang.
 */
const alreadyMarked = (html, text, lang) => {
  const needle = text.replace(/\s+/g, " ");
  const holders = Array.from(parseHtml(html).querySelectorAll("[lang]")).filter((el) =>
    el.textContent.replace(/\s+/g, " ").includes(needle),
  );
  if (!holders.length) return false;
  const innermost = holders.find((el) => !holders.some((other) => other !== el && el.contains(other)));
  return !lang || primary(innermost.getAttribute("lang")) === primary(lang);
};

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
      if (alreadyMarked(html, span.text, span.lang)) continue;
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

const PageLanguageFix = ({ detectedName, detected, pageName, hash, blocks }) => {
  const { dismiss } = useDispatch(STORE);
  const { updateBlockAttributes } = useBlockActions();
  return (
    <div>
      <p>
        {sprintf(
          /* translators: %s: content language, e.g. Hungarian */
          __("If only this post is in %s, mark its content: screen readers then use the right pronunciation.", "bears-accessibility"),
          detectedName,
        )}
      </p>
      <ApplyButton
        label={sprintf(/* translators: %s: language name */ __("Mark the content as %s", "bears-accessibility"), detectedName)}
        onClick={() => {
          for (const { clientId, attributes } of markAllLanguage(blocks, detected)) {
            updateBlockAttributes(clientId, attributes);
          }
        }}
      />
      <More
        summary={sprintf(
          /* translators: %s: language name, e.g. Hungarian */
          __("Is the whole website in %s?", "bears-accessibility"),
          detectedName,
        )}
      >
        <p>{__("Then change the site language instead.", "bears-accessibility")}</p>
      {settings.ai.canManage && settings.generalSettingsUrl ? (
        <Button variant="secondary" href={settings.generalSettingsUrl} target="_blank" __next40pxDefaultSize>
          {__("Open site language settings", "bears-accessibility")}
          <span className="screen-reader-text">{__("(opens in a new tab)", "bears-accessibility")}</span>
          <span aria-hidden="true"> ↗</span>
        </Button>
      ) : (
        <p className="bears-ai-reason">
          {__("Ask your site administrator to change the site language.", "bears-accessibility")}
        </p>
      )}
      <p className="bears-muted">
        {__("A multilingual plugin (e.g. Polylang) can also set the language per post.", "bears-accessibility")}
      </p>
      </More>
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
      <NotProblem kind="language:page" onClick={() => dismiss(dismissKey("page-language", "page", hash), detectedName)} />
    </div>
  );
};

export const PageLanguage = (block, iframeBody, ctx) => {
  if (block !== ctx.doc.allBlocks[0]) return null;
  const info = contentLanguageInfo(ctx.doc.docText());
  if (!info.overridden) return null;
  const page = info.page;
  const detected = { lang: info.detected };

  const hash = `${primary(page)}>${detected.lang}`;
  if (ctx.audit.dismissed[dismissKey("page-language", "page", hash)]) return null;
  // Already marked as a whole ("Mark the content as …"): nothing left to do.
  if (allMarkedAs(ctx.doc.allBlocks, detected.lang)) return null;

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
    fixComponent: (
      <PageLanguageFix
        detectedName={detectedName}
        detected={detected.lang}
        pageName={pageName}
        hash={hash}
        blocks={ctx.doc.allBlocks}
      />
    ),
    block,
  };
};
PageLanguage.usesContext = true;
PageLanguage.scope = ["content"];

export default LanguageOfParts;
