/**
 * 1.4 – Empty or generic page title (WCAG 2.4.2, A).
 *
 * The post / page title becomes the browser tab title and the first thing a
 * screen reader announces. Reported once, on the first block. An empty title
 * is an error; a generic one ("Untitled", "Test", "Hello world!") a warning
 * that can be dismissed. AI: proposes a title from the content.
 */
import { useState } from "@wordpress/element";
import { __ } from "@wordpress/i18n";
import { Button, TextControl } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import ApplyButton from "../ApplyButton";
import AiButton from "../ai/AiButton";
import AiStatus from "../ai/AiStatus";
import { useAiTask } from "../ai/useAiTask";
import { contentLanguage } from "../core/language";
import { isAiAvailable, SEVERITY } from "../core/settings";
import { hash } from "../core/text";
import { isGenericTitle } from "../core/checks14";
import { dismissKey, dismissLabel, STORE } from "../audit/store";
import { NotProblem } from "../notProblemWhen";

const FixComponent = ({ ctx, generic, dismissHash, title }) => {
  const [text, setText] = useState("");
  const { editPost } = useDispatch("core/editor");
  const { dismiss } = useDispatch(STORE);
  const ai = useAiTask("page-title");

  const suggest = async (force = false) => {
    const result = await ai.run(
      {
        lang: contentLanguage(ctx.doc.docText(1500)),
        current: title,
        text: ctx.doc.docText(2500),
      },
      { force },
    );
    if (result?.title) setText(result.title);
  };

  return (
    <div>
      {isAiAvailable() && (
        <AiButton describe={__("AI suggests a title from the page content.", "bears-accessibility")} ready={__("Review or edit the suggested title before using it.", "bears-accessibility")} onClick={() => suggest(!!ai.result)} busy={ai.status === "loading"} done={!!ai.result}>
          {__("Suggest a title with AI", "bears-accessibility")}
        </AiButton>
      )}
      <AiStatus loadingText={__("Reading the page and writing a title…", "bears-accessibility")} {...ai} onRetry={() => suggest(true)} />
      <TextControl
        label={__("Type a title that says what the page is about:", "bears-accessibility")}
        help={__("For example: “Spring Open Day 2027”. It appears in the browser tab and in search results.", "bears-accessibility")}
        value={text}
        onChange={setText}
      />
      <ApplyButton
        label={__("Use this title", "bears-accessibility")}
        onClick={() => editPost({ title: text.trim() })}
        disabled={!text.trim()}
        hint={__("Write the title first.", "bears-accessibility")}
      />
      {generic && (
        <NotProblem
          kind="PageTitle"
          onClick={() => dismiss(dismissKey("page-title", "page", dismissHash), dismissLabel(__("The title says little about the page", "bears-accessibility"), title))}
        />
      )}
    </div>
  );
};

const PageTitle = (block, iframeBody, ctx) => {
  if (block !== ctx.doc.allBlocks[0]) return null;
  const title = String(ctx.doc.postTitle || "").trim();
  const lang = contentLanguage(ctx.doc.docText(1000));
  const empty = !title;
  const generic = !empty && isGenericTitle(title, lang);
  if (!empty && !generic) return null;

  const dismissHash = hash(title.toLowerCase());
  if (generic && ctx.audit.dismissed?.[dismissKey("page-title", "page", dismissHash)]) return null;

  return {
    key: "PageTitle",
    severity: empty ? SEVERITY.ERROR : SEVERITY.WARNING,
    title: empty
      ? __("This page has no title", "bears-accessibility")
      : __("The title says little about the page", "bears-accessibility"),
    facts: empty ? undefined : [[__("Current title", "bears-accessibility"), title]],
    what: "",
    why: __(
      "The title is shown in the browser tab, in bookmarks and in search results, and screen readers announce it first. A clear title tells visitors where they are.",
      "bears-accessibility",
    ),
    fixComponent: <FixComponent ctx={ctx} generic={generic} dismissHash={dismissHash} title={title} />,
    block,
  };
};
PageTitle.usesContext = true;
PageTitle.scope = ["content"];

export default PageTitle;
