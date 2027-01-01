/**
 * R2 – Link purpose (WCAG 2.4.4 / 2.4.9).
 *
 *  1. local pre-filter (core/links.js): empty, URL as text, generic phrase,
 *     same text → different targets, file without type, new tab without warning
 *  2. batch AI audit (one request for all candidates) → verdict + suggestion
 *  3. on-demand AI suggestion for a single link from the fix component
 */
import { useState } from "@wordpress/element";
import { quote, truncate } from "../core/text";
import { __, sprintf } from "@wordpress/i18n";
import { Button, Notice, TextControl } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import HighlightBlock from "../HighlightBlock";
import ApplyButton from "../ApplyButton";
import OptionButton from "../OptionButton";
import AiStatus from "../ai/AiStatus";
import AiButton from "../ai/AiButton";
import { useAiTask } from "../ai/useAiTask";
import { dismissKey, dismissLabel, getFreshResult, STORE } from "../audit/store";
import { buildLinkTextIndex, classifyLink, extractLinks, fileTypeOf, newTabNote, normalizeLinkText } from "../core/links";
import { contentLanguage } from "../core/language";
import { appendToLinkText, replaceLinkText } from "../core/edit";
import {
  canRelink,
  markedContext,
  originalSentence,
  parseRewrite,
  previewRelink,
  previewRewrite,
  rewriteSentence,
  previewReplace,
  relinkWords,
  repeatsSentence,
} from "../core/linkfix";

/** Which fix to show first for an AI result. */
const initialMode = (link, result) => {
  if (result?.fix === "relink" && canRelink(link, result.anchor)) return "relink";
  if (result?.fix === "rewrite" && parseRewrite(result.rewrite, link.text) && link.kind === "richtext") return "rewrite";
  return "replace";
};
import { isAiAvailable, SEVERITY } from "../core/settings";
import { NotProblem } from "../notProblemWhen";
import { useBlockActions } from "../core/blockActions";

const IMPACT_OUT_OF_CONTEXT = __("Screen reader users often hear only the link text, without the sentence around it.", "bears-accessibility");

/** [card title, severity, who is affected] per kind of link problem. */
const MESSAGES = {
  empty: [
    __("This link has no text", "bears-accessibility"),
    SEVERITY.ERROR,
    __("Screen readers announce it only as “link”, without saying where it goes.", "bears-accessibility"),
  ],
  symbol: [
    __("The link text is only a symbol", "bears-accessibility"),
    SEVERITY.WARNING,
    __("Screen readers read the symbol's name, or nothing, not where the link goes.", "bears-accessibility"),
  ],
  noname: [
    __("This file has no name", "bears-accessibility"),
    SEVERITY.WARNING,
    __("Visitors only see a “Download” button, without knowing which file it is.", "bears-accessibility"),
  ],
  filename: [
    __("The link text is a file name", "bears-accessibility"),
    SEVERITY.WARNING,
    __("A file name often says little, and screen readers read out its symbols.", "bears-accessibility"),
  ],
  url: [
    __("The link text is a web address", "bears-accessibility"),
    SEVERITY.WARNING,
    __("Screen readers read the address out character by character.", "bears-accessibility"),
  ],
  generic: [__("The link text does not say where it goes", "bears-accessibility"), SEVERITY.WARNING, IMPACT_OUT_OF_CONTEXT],
  duplicate: [
    __("The same link text leads to different places", "bears-accessibility"),
    SEVERITY.WARNING,
    __("In a list of links, visitors can't tell these links apart.", "bears-accessibility"),
  ],
  file: [
    __("The link does not say it opens a file", "bears-accessibility"),
    SEVERITY.SUGGESTION,
    __("Visitors don't expect a download or a file that opens in another program.", "bears-accessibility"),
  ],
  new_tab: [
    __("The link opens a new tab without warning", "bears-accessibility"),
    SEVERITY.SUGGESTION,
    __("The Back button then does not work, which confuses many visitors.", "bears-accessibility"),
  ],
  short: [__("The link text may not say where it goes", "bears-accessibility"), SEVERITY.SUGGESTION, IMPACT_OUT_OF_CONTEXT],
};

/** The paragraph after the fix, with the new link underlined. */
const Preview = ({ parts }) =>
  parts ? (
    <div className="bears-link-preview">
      <span className="bears-link-preview__label">{__("After the fix:", "bears-accessibility")}</span>{" "}
      {parts.before}
      <span className="bears-link-preview__link">{parts.link || "…"}</span>
      {parts.after}
    </div>
  ) : null;

const FixComponent = ({ block, iframeBody, link, hint, aiResult, ctx }) => {
  const [result, setResult] = useState(aiResult);
  const [mode, setMode] = useState(initialMode(link, aiResult));
  const [text, setText] = useState(result?.suggestion || "");
  // Suggestions the BEARS filter rejected (they repeated the sentence): sent back
  // to the AI as "do not propose again" and explained to the editor.
  const [avoid, setAvoid] = useState(result?.rejected ? [result.rejected] : []);
  const [badRewrites, setBadRewrites] = useState(result?.rejected_why === "bad_rewrite" ? 1 : 0);
  const [usedModel, setUsedModel] = useState("");
  const ai = useAiTask("audit-links");
  const { updateBlockAttributes } = useBlockActions();
  const { dismiss } = useDispatch(STORE);

  const apply = (attrs) => {
    if (!attrs) return false;
    updateBlockAttributes(block.clientId, attrs);
    HighlightBlock(block, iframeBody, false);
    return true;
  };

  const suggest = async (forceFix = "") => {
    // After two invalid rewrites from the same model, ask for another one.
    const escalate = badRewrites >= 2;
    const response = await ai.run(
      {
        lang: contentLanguage(ctx.doc.docText()),
        escalate,
        items: [
          {
            id: link.id,
            text: link.text,
            href: link.href,
            title: link.title,
            sentence: link.kind === "button" ? link.sentence : markedContext(link),
            heading: ctx.doc.nearestHeading(block),
            hint,
            avoid,
            force_fix: forceFix,
          },
        ],
      },
      { force: true },
    );
    const item = response?.items?.[link.id];
    if (!item) return;
    if (item.rejected) setAvoid((list) => [...new Set([...list, item.rejected])]);
    if (item.rejected_why === "bad_rewrite") setBadRewrites((n) => n + 1);
    setUsedModel(escalate ? response?._model || "" : "");
    setResult(item);
    setMode(initialMode(link, item));
    setText(item.suggestion || "");
  };

  const quickFix =
    hint === "file"
      ? ` (${fileTypeOf(link.href)})`
      : hint === "new_tab"
        ? // Goes into the page: content language, not the UI language.
          ` (${newTabNote(contentLanguage(ctx.doc.docText()))})`
        : null;

  const duplicate = mode === "replace" && text.trim() && repeatsSentence(link, text);
  const relinkInstead = !!duplicate && canRelink(link, text.trim());
  // A link at the start of a sentence starts with a capital letter.
  const startsSentence = /(^|[.!?…]\s*)$/.test((link.before || "").trimEnd() ? `${(link.before || "").trimEnd()} ` : "");
  const finalText = startsSentence && text.trim() ? text.trim().charAt(0).toLocaleUpperCase() + text.trim().slice(1) : text.trim();

  return (
    <div className="bears-link-fix">
      {/* No address yet: the AI can only guess where the link goes. */}
      {!link.href && isAiAvailable() && (
        <Notice spokenMessage="" status="info" isDismissible={false}>
          {__("Set the link destination first for a more reliable AI suggestion.", "bears-accessibility")}
        </Notice>
      )}
      {result?.reason && <p className="bears-ai-reason">{result.reason}</p>}

      {quickFix && mode === "replace" && (
        <>
          <Preview parts={previewReplace(link, `${link.text}${quickFix}`)} />
          <ApplyButton
            label={
              hint === "new_tab"
                ? __("Add the new-tab warning", "bears-accessibility")
                : sprintf(/* translators: %s: file type note, e.g. (PDF) */ __("Add “%s”", "bears-accessibility"), quickFix.trim())
            }
            onClick={() => apply(appendToLinkText(block, link, quickFix))}
          />
          <OptionButton onClick={() => setMode("write")}>
            {__("Write a new link text instead", "bears-accessibility")}
          </OptionButton>
        </>
      )}

      {mode === "rewrite" ? (
        (() => {
          // Can the rewrite be applied without losing formatting? If not, and the
          // new link words already stand in the sentence, link those words instead.
          const rewriteAttrs = rewriteSentence(block, link, result.rewrite);
          const anchor = parseRewrite(result.rewrite, link.text)?.link || "";
          const fallbackRelink = !rewriteAttrs && canRelink(link, anchor);
          if (fallbackRelink) {
            return (
              <>
                <p>
                  {__(
                    "This sentence has other formatting, so BEARS keeps the sentence and makes the words that already name the destination the link:",
                    "bears-accessibility",
                  )}
                </p>
                <Preview parts={previewRelink(link, anchor)} />
                <ApplyButton
                  label={__("Make these words the link", "bears-accessibility")}
                  onClick={() => apply(relinkWords(block, link, anchor))}
                />
                <OptionButton onClick={() => setMode("replace")}>
                  {__("Write a new link text instead", "bears-accessibility")}
                </OptionButton>
              </>
            );
          }
          return (
            <>
              <p>
                {__(
                  "A new link text alone would repeat the sentence. Rewrite the sentence so the link itself says where it goes:",
                  "bears-accessibility",
                )}
              </p>
              <Preview parts={previewRewrite(link, result.rewrite)} />
              {!rewriteAttrs && (
                <Notice spokenMessage="" status="warning" isDismissible={false}>
                  {__(
                    "BEARS cannot replace this sentence without losing text or formatting. Edit it in the editor as shown above.",
                    "bears-accessibility",
                  )}
                </Notice>
              )}
              {rewriteAttrs && (
                <>
                  <p className="bears-muted">
                    {sprintf(
                      /* translators: %s: the sentence that is replaced */
                      __("It replaces this sentence: %s", "bears-accessibility"),
                      quote(truncate(originalSentence(link), 220)),
                    )}
                  </p>
                  <ApplyButton label={__("Use this sentence", "bears-accessibility")} onClick={() => apply(rewriteAttrs)} />
                </>
              )}
              <OptionButton onClick={() => setMode("replace")}>
                {__("Write a new link text instead", "bears-accessibility")}
              </OptionButton>
            </>
          );
        })()
      ) : mode === "relink" ? (
        <>
          <p>
            {__(
              "The sentence already says where the link goes. Make those words the link and remove the generic text.",
              "bears-accessibility",
            )}
          </p>
          <Preview parts={previewRelink(link, result.anchor)} />
          <ApplyButton
            label={__("Make these words the link", "bears-accessibility")}
            onClick={() => apply(relinkWords(block, link, result.anchor))}
          />
          <OptionButton onClick={() => setMode("replace")}>
            {__("Write a new link text instead", "bears-accessibility")}
          </OptionButton>
        </>
      ) : quickFix && mode === "replace" ? null : (
        <>
          {isAiAvailable() && !quickFix && link.kind === "richtext" && result?.rejected && (
            // A new link text keeps repeating the sentence: ask for a rewritten sentence.
            <AiButton describe={__("AI rewrites the sentence so the link says where it goes.", "bears-accessibility")} ready={__("Review or edit the suggested sentence before applying it.", "bears-accessibility")} onClick={() => suggest("rewrite")} busy={ai.status === "loading"}>
              {__("Rewrite the sentence with AI", "bears-accessibility")}
            </AiButton>
          )}
          {isAiAvailable() && !quickFix && !(result?.rejected && link.kind === "richtext") && (
            <AiButton describe={__("AI suggests link text from the sentence and the link address.", "bears-accessibility")} ready={__("Review or edit the suggested link text before applying it.", "bears-accessibility")} onClick={() => suggest()} busy={ai.status === "loading"}>
              {result
                ? __("Suggest another link text", "bears-accessibility")
                : __("Suggest link text with AI", "bears-accessibility")}
            </AiButton>
          )}
          <AiStatus loadingText={__("Writing link text…", "bears-accessibility")} {...ai} onRetry={() => suggest()} />
          {usedModel && (
            <p className="description">
              {sprintf(
                /* translators: %s: AI model name */
                __("The first model kept failing, so BEARS asked another one: %s.", "bears-accessibility"),
                usedModel,
              )}
            </p>
          )}
          {result?.rejected && !text.trim() && (
            <Notice spokenMessage="" status="info" isDismissible={false}>
              {result.rejected_why === "bad_rewrite"
                ? sprintf(
                    /* translators: %s: the rejected sentence */
                    __(
                      "The AI rewrote the sentence as “%s”, but it kept the old link text or cut a word in two, so BEARS did not offer it. Try again or write your own link text.",
                      "bears-accessibility",
                    ),
                    result.rejected,
                  )
                : sprintf(
                    /* translators: %s: the rejected link text */
                    __(
                      "The AI suggested “%s”, but those words are already in the sentence, so it would say the same thing twice. Let the AI rewrite the sentence, or write your own link text.",
                      "bears-accessibility",
                    ),
                    result.rejected,
                  )}
            </Notice>
          )}
          {link.imageOnly && (
            <p className="bears-muted">{__("The link is a picture: your text becomes its alternative text.", "bears-accessibility")}</p>
          )}
          <TextControl
            label={__("Type the new link text:", "bears-accessibility")}
            value={text}
            onChange={setText}
            help={__("For example: “Map of the garden”. Say where the link goes or what it does; it must still read well in the sentence.", "bears-accessibility")}
          />
          {/* Words already in the sentence: Apply links them instead of saying it twice. */}
          {text.trim() && link.kind === "richtext" && (
            <Preview parts={relinkInstead ? previewRelink(link, text.trim()) : previewReplace(link, finalText)} />
          )}
          {duplicate && (
            <Notice spokenMessage="" status="warning" isDismissible={false}>
              {relinkInstead
                ? __(
                    "These words are already in the sentence. Apply makes them the link, so the sentence does not say the same thing twice.",
                    "bears-accessibility",
                  )
                : __(
                    "These words are already in the sentence, so it would say the same thing twice. Write a different text.",
                    "bears-accessibility",
                  )}
            </Notice>
          )}
          <ApplyButton
            onClick={() => apply(relinkInstead ? relinkWords(block, link, text.trim()) : replaceLinkText(block, link, finalText))}
            disabled={!text.trim() || (duplicate && !relinkInstead)}
            hint={
              duplicate && !relinkInstead
                ? __("Write a text that is not in the sentence yet.", "bears-accessibility")
                : __("Write the new link text first.", "bears-accessibility")
            }
          />
          {result?.fix === "relink" && canRelink(link, result.anchor) && (
            <OptionButton onClick={() => setMode("relink")}>
              {__("Use the words already in the sentence", "bears-accessibility")}
            </OptionButton>
          )}
        </>
      )}

      {hint !== "empty" && (
        <NotProblem
          kind={`link:${hint}`}
          onClick={() => dismiss(dismissKey("links", link.id, link.hash), dismissLabel((MESSAGES[hint] || MESSAGES.short)[0], link.text))}
        />
      )}
    </div>
  );
};

/** Where a duplicate-text link stands in its group, and where the others go. */
/**
 * A link address as short as it can be while still telling links apart:
 * same site → the path ("/summer"), other sites → host and path, no "https://".
 */
export const shortHref = (href) => {
  if (!href) return href;
  try {
    const url = new URL(href, window.location.href);
    if (!/^https?:$/.test(url.protocol)) return href;
    const rest = `${url.pathname}${url.search}${url.hash}`;
    if (url.host === window.location.host) return rest || "/";
    return `${url.host.replace(/^www\./, "")}${rest === "/" ? "" : rest}`;
  } catch (e) {
    return href;
  }
};

/** The path alone when every address is on the same host, else shortHref. */
const hostOf = (href) => {
  try {
    return new URL(href, window.location.href).host;
  } catch (e) {
    return "";
  }
};
const shortHrefs = (hrefs) => {
  const hosts = new Set(hrefs.map(hostOf));
  if (hosts.size !== 1 || ![...hosts][0]) return hrefs.map(shortHref);
  return hrefs.map((h) => {
    const u = new URL(h, window.location.href);
    return `${u.pathname}${u.search}${u.hash}` || "/";
  });
};

const groupFacts = (hint, link, groups) => {
  if (hint !== "duplicate") return [];
  const group = groups.get(normalizeLinkText(link.text)) || [];
  if (group.length < 2) return [];
  const position = group.findIndex((l) => l.id === link.id) + 1;
  const otherHrefs = [...new Set(group.filter((l) => l.id !== link.id).map((l) => l.href).filter(Boolean))];
  const [own, ...others] = shortHrefs([link.href || "", ...otherHrefs]);
  return [
    [__("Destination", "bears-accessibility"), own || __("Not set", "bears-accessibility")],
    [
      __("Same link text", "bears-accessibility"),
      sprintf(
        /* translators: 1: position of this link, 2: number of links with the same text */
        __("%1$d of %2$d links – each needs a different text", "bears-accessibility"),
        position,
        group.length,
      ),
    ],
    ...(others.length ? [[__("Other destinations", "bears-accessibility"), others.join(", ")]] : []),
  ];
};

const LinkText = (block, iframeBody, ctx) => {
  const links = extractLinks(block);
  if (!links.length) return null;

  // Page-wide index (same text → different targets), computed once per scan.
  ctx._linkTextIndex =
    ctx._linkTextIndex || buildLinkTextIndex(ctx.doc.allBlocks.flatMap(extractLinks));
  // Links grouped by text, in page order: "2 of 3" on cards of the same text.
  if (!ctx._linkGroups) {
    ctx._linkGroups = new Map();
    for (const l of ctx.doc.allBlocks.flatMap(extractLinks)) {
      const norm = normalizeLinkText(l.text);
      if (!norm) continue;
      if (!ctx._linkGroups.has(norm)) ctx._linkGroups.set(norm, []);
      ctx._linkGroups.get(norm).push(l);
    }
  }

  const problems = [];
  for (const link of links) {
    const local = classifyLink(link, ctx._linkTextIndex);
    const aiResult = getFreshResult(ctx.audit, "links", link.id, link.hash);
    const dismissed = ctx.audit.dismissed[dismissKey("links", link.id, link.hash)];

    if (dismissed) continue;
    if (!local && !aiResult) continue;
    // "short" texts are only reported if the AI confirms the problem.
    if (local?.hint === "short" && !aiResult) continue;

    const hint = local?.hint || "short";
    const [what, severity, impact] = MESSAGES[hint];
    problems.push({
      key: `LinkText:${link.id}`,
      // Found by the AI (the rule alone would not report it).
      source: !local || local.hint === "short" ? "ai" : "rule",
      // The card carries AI advice (suggested text) even when a rule found it.
      aiAdvice: !!aiResult,
      // The AI can only RAISE a suggestion to a warning ("fail"); it never lowers
      // a deterministic error such as an empty link (that must keep blocking saving).
      severity: aiResult?.verdict === "fail" && severity === SEVERITY.SUGGESTION ? SEVERITY.WARNING : severity,
      what: aiResult && hint === "short" ? __("The link text does not say where it goes", "bears-accessibility") : what,
      impact,
      why: __(
        "Screen reader users often navigate by a list of links, out of context. The link text alone should tell where the link goes or what it does.",
        "bears-accessibility",
      ),
      fixComponent: (
        <FixComponent
          key={aiResult ? "ai" : "plain"}
          block={block}
          iframeBody={iframeBody}
          link={link}
          hint={hint}
          aiResult={aiResult}
          ctx={ctx}
        />
      ),
      block,
      // The exact words are marked inside the paragraph, not only the block.
      mark: link.text,
      facts: [
        [__("Current link text", "bears-accessibility"), quote(link.text || "—")],
        ...(hint === "duplicate" && groupFacts(hint, link, ctx._linkGroups).length
          ? groupFacts(hint, link, ctx._linkGroups)
          : [[__("Destination", "bears-accessibility"), shortHref(link.href) || __("Not set", "bears-accessibility")]]),
      ],
    });
  }
  return problems;
};

export default LinkText;
