import { __, _n, sprintf } from "@wordpress/i18n";
import { speak } from "@wordpress/a11y";
import { describeProblem } from "./core/ruleMeta";
import { countPhrase } from "./core/countPhrase";
import { useState, useEffect, useMemo, useRef } from "@wordpress/element";
import SearchForProblems from "./SearchForProblems";
import { useSelect, useDispatch } from "@wordpress/data";
import HighlightBlock from "./HighlightBlock";
import "../index.scss";
import IssueCard from "./IssueCard";
import { Button } from "@wordpress/components";
import { cog } from "@wordpress/icons";
import { STORE as AUDIT_STORE } from "./audit/store";
import AuditPanel, { MeaningUnavailable } from "./audit/AuditPanel";
import { buildDocumentContext } from "./core/context";
import { contentLanguageInfo, languageName } from "./core/language";
import { isAiAvailable, settings, SEVERITY, sortBySeverity } from "./core/settings";
import { coreDecorativeAttr, DECORATIVE_ATTR, IMAGE_BLOCKS } from "./core/registerExtensions";
import { legacyDecorativeFix } from "./core/legacyDecorative";


const SideBar = ({ iframeBody }) => {
  const [currentIndex, setCurrentIndex] = useState(0);

  const observerRef = useRef(null);

  const { lockPostSaving, unlockPostSaving } = useDispatch("core/editor");

  const editorSettings = useSelect((select) => {
    return select("core/block-editor").getSettings();
  }, []);

  const getAllBlocks = (blocks) => {
    if (blocks) {
      return blocks.flatMap((b) => [b, ...getAllBlocks(b.innerBlocks)]);
    }
  };

  const allBlocks = useSelect((select) => {
    const topLevelBlocks = select("core/block-editor").getBlocks();
    return getAllBlocks(topLevelBlocks);
  });

  // BEARS 1.0.x decorative flag → core's own attribute (silently, once per block).
  const blockEditor = useDispatch("core/block-editor");
  useEffect(() => {
    for (const block of allBlocks || []) {
      if (!IMAGE_BLOCKS.includes(block.name)) continue;
      const attrs = legacyDecorativeFix(block, coreDecorativeAttr(block.name), DECORATIVE_ATTR);
      if (!attrs) continue;
      blockEditor.__unstableMarkNextChangeAsNotPersistent?.();
      blockEditor.updateBlockAttributes(block.clientId, attrs);
    }
  }, [allBlocks]);

  const auditState = useSelect((select) => select(AUDIT_STORE).getState(), []);
  const postTitle = useSelect(
    (select) => select("core/editor").getEditedPostAttribute("title") || "",
    [],
  );

  const problems = useMemo(
    () =>
      sortBySeverity(
        SearchForProblems(allBlocks, iframeBody, editorSettings, {
          auditState,
          postTitle,
        }),
      ),
    [allBlocks, auditState, postTitle],
  );

  // Only certain (deterministic) errors block saving; AI / heuristic
  // warnings and suggestions never lock the post.
  const errorCount = problems.filter((p) => p.severity === SEVERITY.ERROR).length;

  const auditDoc = useMemo(
    () => buildDocumentContext(allBlocks || [], { postTitle }),
    [allBlocks, postTitle],
  );


  useEffect(() => {
    if (!problems?.length || !iframeBody) return;

    if (currentIndex >= problems?.length) {
      setCurrentIndex(Math.max(0, problems.length - 1));
    }

    if (!observerRef.current) {
      observerRef.current = new MutationObserver(() => {});

      observerRef.current.observe(iframeBody, {
        childList: true,
        subtree: true,
      });
    }

    if (errorCount > 0) {
      lockPostSaving("problems-lock");
    } else {
      unlockPostSaving("problems-lock");
    }

    return () => {
      if (observerRef.current) {
        observerRef.current.disconnect();
        observerRef.current = null;
      }
    };
  }, [problems.length, errorCount]);

  useEffect(() => {
    if (!problems.length) unlockPostSaving("problems-lock");
  }, [problems.length]);

  useEffect(() => {
    if (problems.length === 0 || currentIndex > problems.length - 1) return;
    problems.forEach((problem) =>
      HighlightBlock(problem.block, iframeBody, false),
    );

    HighlightBlock(problems[currentIndex].block, iframeBody, true, problems[currentIndex].severity);
  }, [currentIndex, problems.length]);

  // Focus management for keyboard and screen reader users.
  const sidebarRef = useRef(null);
  const statusRef = useRef(null);
  const shownKeyRef = useRef(null);
  const [focusTitle, setFocusTitle] = useState(false);
  const [focusPager, setFocusPager] = useState(null);
  const [fixedMsg, setFixedMsg] = useState("");

  // When the card on screen disappears (it was fixed) while the user works in
  // the panel, move focus to the next card – or to the status line when none
  // is left – and say how many issues remain. Typing in the canvas is left alone.
  useEffect(() => {
    const shown = shownKeyRef.current;
    const keys = problems.map((p) => p.key);
    if (shown && !keys.includes(shown)) {
      const active = document.activeElement;
      const inPanel = !active || active === document.body || sidebarRef.current?.contains(active);
      if (inPanel) {
        // "Fixed. N issues left." becomes part of the element that receives
        // focus (hidden text), so the screen reader reads it together with the
        // new title. A separate live announcement would be cut off by the focus move.
        // With issues left, the card adds its position ("Fixed. 2nd issue of 7: …").
        setFixedMsg(
          problems.length
            ? __("Fixed.", "bears-accessibility")
            : `${__("Fixed.", "bears-accessibility")} ${__("No issues left.", "bears-accessibility")}`,
        );
        if (problems.length) setFocusTitle(true);
        else setTimeout(() => statusRef.current?.focus(), 0);
      }
    }
    shownKeyRef.current = problems[Math.min(currentIndex, problems.length - 1)]?.key || null;
  }, [problems, currentIndex]);

  // Paging keeps focus on the arrow (so it can be pressed again). The arrows
  // are described by the card position and title, so the screen reader reads
  // "3rd issue of 8: …" when focus returns to the arrow on the new card.
  const goTo = (i, dir) => {
    // Keep focus on the arrow only if it was there (keyboard or click).
    const active = document.activeElement;
    if (active && sidebarRef.current?.querySelector(".bears-issue__nav")?.contains(active)) setFocusPager(dir);
    setFixedMsg("");
    setCurrentIndex(i);
    // Focus stays on the arrow, so a polite message is not interrupted.
    const p = problems[i];
    if (p) {
      speak(
        sprintf(
          /* translators: 1: issue number, 2: number of issues (in Hungarian with article and suffix, e.g. "a 7-ből"), 3: issue title */
          __("Issue %1$d of %2$s: %3$s", "bears-accessibility"),
          i + 1,
          countPhrase(problems.length, settings.lang.ui),
          describeProblem(p).title || "",
        ),
        "polite",
      );
    }
  };

  const langInfo = useMemo(() => contentLanguageInfo(auditDoc.docText?.() || ""), [auditDoc]);
  // Shown only when the two differ: then suggestions arrive in another language
  // than the interface, which would otherwise look like a bug.
  const base = (code) => (code || "").toLowerCase().split(/[-_]/)[0];
  const langLine =
    langInfo.lang &&
    settings.lang.ui &&
    base(langInfo.lang) !== base(settings.lang.ui) &&
    sprintf(
      /* translators: %s: content language name */
      __("Suggestions are written in the content language (%s).", "bears-accessibility"),
      languageName(langInfo.lang),
    );

  const current = problems[currentIndex];
  // Step 1 = structure (rules), step 2 = meaning (AI). Counted separately so a
  // clean structure is never presented as "everything is fine".
  const ruleProblems = problems.filter((p) => p.source !== "ai");
  // Every card with an AI badge counts as an AI suggestion (one number, matching the badges).
  const aiCount = problems.filter((p) => p.source === "ai" || p.aiAdvice).length;
  const n = (severity) => ruleProblems.filter((p) => p.severity === severity).length;
  const errors = n(SEVERITY.ERROR);
  const warnings = n(SEVERITY.WARNING);
  const suggestions = n(SEVERITY.SUGGESTION);

  const parts = [
    errors && sprintf(_n("%d error", "%d errors", errors, "bears-accessibility"), errors),
    warnings && sprintf(_n("%d warning", "%d warnings", warnings, "bears-accessibility"), warnings),
    suggestions && sprintf(_n("%d suggestion", "%d suggestions", suggestions, "bears-accessibility"), suggestions),
  ].filter(Boolean);

  const structureTone = errors ? "error" : warnings ? "warning" : suggestions ? "suggestion" : "ok";
  const structureTitle = parts.length
    ? sprintf(
        /* translators: %s: list like "1 error, 2 warnings" */
        __("Structure: %s", "bears-accessibility"),
        parts.join(", "),
      )
    : __("Structure: no issues", "bears-accessibility");
  const structureSub = errors
    ? __("Fix the errors before saving.", "bears-accessibility")
    : __("Checked automatically while you edit.", "bears-accessibility");

  return (
    <div className="bears-sidebar" ref={sidebarRef}>
      {/* What this plugin is (under the WordPress title row "BEARS"). */}
      <div className="bears-identity">
        <span className="bears-identity__name">Block Editor Accessibility Repair System</span>
        {settings.ai.canManage && settings.ai.settingsUrl && (
          <Button
            href={settings.ai.settingsUrl}
            icon={cog}
            size="small"
            label={__("BEARS settings", "bears-accessibility")}
          />
        )}
      </div>

      {/* Which languages BEARS works with: fixes are written in the content
          language, explanations in the admin language. */}
      {langLine && <p className="bears-langs">{langLine}</p>}

      {/* Step 1: structure – rule-based, always on. */}
      {/* Not a live region: count changes after a fix are announced once, by the
          sidebar ("Fixed. N issues left."), instead of competing announcements. */}
      <div className={`bears-step bears-step--${structureTone}`} tabIndex={-1} ref={statusRef}>
        <span className="bears-step__num" aria-hidden="true">1</span>
        <div className="bears-step__body">
          {!problems.length && fixedMsg && <span className="screen-reader-text">{fixedMsg} </span>}
          <strong>{structureTitle}</strong>
          <span>{structureSub}</span>
        </div>
      </div>

      {/* Step 2: meaning – AI, on request. */}
      {isAiAvailable() ? <AuditPanel doc={auditDoc} aiCount={aiCount} /> : <MeaningUnavailable aiCount={aiCount} />}

      {current && (
        <IssueCard
          problem={current}
          index={currentIndex}
          total={problems.length}
          onPrev={() => goTo(Math.max(0, currentIndex - 1), "prev")}
          onNext={() => goTo(Math.min(problems.length - 1, currentIndex + 1), "next")}
          focusPager={focusPager}
          onPagerFocused={() => setFocusPager(null)}
          focusTitle={focusTitle}
          onTitleFocused={() => setFocusTitle(false)}
          fixedMsg={fixedMsg}
        />
      )}

    </div>
  );
};

export default SideBar;
