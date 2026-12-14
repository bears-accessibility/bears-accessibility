import { __, _n, sprintf } from "@wordpress/i18n";
import { speak } from "@wordpress/a11y";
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
import { isAiAvailable, settings, SEVERITY, sortBySeverity } from "./core/settings";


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
        if (problems.length) {
          setFocusTitle(true);
          speak(sprintf(_n("%d issue left.", "%d issues left.", problems.length, "bears-accessibility"), problems.length), "polite");
        } else {
          statusRef.current?.focus();
          speak(__("No issues left.", "bears-accessibility"), "polite");
        }
      }
    }
    shownKeyRef.current = problems[Math.min(currentIndex, problems.length - 1)]?.key || null;
  }, [problems, currentIndex]);

  const goTo = (i) => {
    setCurrentIndex(i);
    setFocusTitle(true);
  };

  const current = problems[currentIndex];
  // Step 1 = structure (rules), step 2 = meaning (AI). Counted separately so a
  // clean structure is never presented as "everything is fine".
  const ruleProblems = problems.filter((p) => p.source !== "ai");
  const aiCount = problems.length - ruleProblems.length;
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

      {/* Step 1: structure – rule-based, always on. */}
      <div className={`bears-step bears-step--${structureTone}`} role="status" tabIndex={-1} ref={statusRef}>
        <span className="bears-step__num" aria-hidden="true">1</span>
        <div className="bears-step__body">
          <strong>{structureTitle}</strong>
          <span>{structureSub}</span>
        </div>
      </div>

      {/* Step 2: meaning – AI, on request. */}
      {isAiAvailable() ? <AuditPanel doc={auditDoc} aiCount={aiCount} /> : <MeaningUnavailable />}

      {current && (
        <IssueCard
          key={current.key}
          problem={current}
          index={currentIndex}
          total={problems.length}
          onPrev={() => goTo(Math.max(0, currentIndex - 1))}
          onNext={() => goTo(Math.min(problems.length - 1, currentIndex + 1))}
          focusTitle={focusTitle}
          onTitleFocused={() => setFocusTitle(false)}
        />
      )}

    </div>
  );
};

export default SideBar;
