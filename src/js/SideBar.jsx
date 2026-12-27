import { __, _n, sprintf } from "@wordpress/i18n";
import { speak } from "@wordpress/a11y";
import { describeProblem } from "./core/ruleMeta";
import { countPhrase } from "./core/countPhrase";
import { useState, useEffect, useMemo, useRef } from "@wordpress/element";
import { useProblems } from "./useProblems";
import { useSelect, useDispatch } from "@wordpress/data";
import HighlightBlock, { markText, clearHighlights } from "./HighlightBlock";
import "../index.scss";
import IssueCard, { IssueNav } from "./IssueCard";
import Summary from "./Summary";
import DoneList, { useMarkedItems } from "./DoneList";
import AllClear from "./AllClear";
import LaterList, { LaterLeft } from "./LaterList";
import OtherTasks from "./OtherTasks";
import { onMarked } from "./core/markEvents";
import { isTemplateType } from "./core/editorContext";
import { usePostponed, isPostponed, postpone, resumePostponed } from "./core/postponed";
import { Button } from "@wordpress/components";
import { STORE as AUDIT_STORE } from "./audit/store";
import AuditPanel, { MeaningUnavailable } from "./audit/AuditPanel";
import { buildDocumentContext } from "./core/context";
import { contentLanguageInfo, languageName } from "./core/language";
import { isAiAvailable, settings, SEVERITY, sortBySeverity } from "./core/settings";
import { coreDecorativeAttr, DECORATIVE_ATTR, IMAGE_BLOCKS } from "./core/registerExtensions";
import { legacyDecorativeFix } from "./core/legacyDecorative";


/**
 * Makes the panel exactly as tall as the space the editor gives it, so the
 * top (summary + AI check) stays put and only the card area scrolls.
 */
const LOW_SCREEN = 700; // px of window height

const useFitHeight = (ref) => {
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    // The editor's own scrolling container around the panel.
    let parent = el.parentElement;
    while (parent && !/(auto|scroll)/.test(window.getComputedStyle(parent).overflowY)) parent = parent.parentElement;
    if (!parent) return undefined;
    // Geometry only (idempotent): from the panel's top to the bottom of the
    // editor's container, minus its padding and anything placed after the
    // panel. Never derived from scrollHeight, which popovers (color picker)
    // can inflate and which would make the panel shrink step by step.
    const fit = () => {
      // Low screens (phones, small windows): no fixed top; the whole panel
      // scrolls like a normal page, so the card gets the room it needs.
      if (window.innerHeight < LOW_SCREEN) {
        el.classList.add("bears-sidebar--flow");
        el.style.height = "";
        return;
      }
      el.classList.remove("bears-sidebar--flow");
      parent.scrollTop = 0;
      const cs = window.getComputedStyle(parent);
      let after = parseFloat(cs.paddingBottom) || 0;
      for (let node = el; node && node !== parent; node = node.parentElement) {
        after += parseFloat(window.getComputedStyle(node).marginBottom) || 0;
        for (let sib = node.nextElementSibling; sib; sib = sib.nextElementSibling) {
          const pos = window.getComputedStyle(sib).position;
          if (pos !== "absolute" && pos !== "fixed") after += sib.offsetHeight;
        }
      }
      const h = Math.floor(parent.getBoundingClientRect().bottom - el.getBoundingClientRect().top - after);
      el.style.height = `${Math.max(240, h)}px`;
    };
    fit();
    // Refit when the editor's container changes, when anything around the
    // panel changes height (a notice above or below it), and when the panel's
    // fixed top grows (the AI check status after a check): otherwise the
    // editor's container starts to scroll too and two scrollbars appear.
    let frame = 0;
    const refit = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(fit);
    };
    const ro = window.ResizeObserver ? new window.ResizeObserver(refit) : null;
    ro?.observe(parent);
    for (let node = el; node && node !== parent; node = node.parentElement) {
      [...(node.parentElement?.children || [])].forEach((sib) => sib !== node && ro?.observe(sib));
    }
    [...el.children].forEach((child) => !child.classList.contains("bears-sidebar__scroll") && ro?.observe(child));
    window.addEventListener("resize", refit);
    return () => {
      window.cancelAnimationFrame(frame);
      ro?.disconnect();
      window.removeEventListener("resize", refit);
      el.style.height = "";
    };
  }, [ref]);
};

const SideBar = ({ iframeBody }) => {
  const [currentIndex, setCurrentIndex] = useState(0);

  const observerRef = useRef(null);

  const { problems: found, allBlocks, auditState, postTitle, postType } = useProblems(iframeBody);
  const template = isTemplateType(postType);
  const customHtml = (allBlocks || []).some((b) => b.name === "core/html");

  // "Fix later": real issues the editor will deal with later. They leave the
  // card queue for this editing session only, but stay "to do" everywhere
  // (count, bar). `problems` = the card queue; `found` = everything to do.
  // Stored in post meta (see core/postponed.js), keyed by content.
  usePostponed();
  const foundKeys = new Set(found.map((p) => p.key));
  const problems = found.filter((p) => !isPostponed(p));
  const postponedItems = found.filter((p) => isPostponed(p));
  const postponed = new Set(postponedItems.map((p) => p.key));
  // Marks are not pruned here: some issues appear only later (GIF timing,
  // AI results). A mark whose content changed simply never matches again.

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


    return () => {
      if (observerRef.current) {
        observerRef.current.disconnect();
        observerRef.current = null;
      }
    };
  }, [problems.length]);

  useEffect(() => {
    // Only the current card's block is outlined: clear everything first (also
    // blocks of fixed or postponed issues, which are no longer in the queue).
    clearHighlights(iframeBody);
    if (problems.length === 0 || currentIndex > problems.length - 1) return;

    HighlightBlock(problems[currentIndex].block, iframeBody, true, problems[currentIndex].severity);
    // A card about a whole part of the page (e.g. a long text without
    // headings) outlines every block of it, scrolled to the first one.
    for (const other of problems[currentIndex].blocks || []) {
      if (other !== problems[currentIndex].block) HighlightBlock(other, iframeBody, true, problems[currentIndex].severity, false);
    }
    markText(problems[currentIndex].block, iframeBody, problems[currentIndex].mark);
  }, [currentIndex, problems.length, problems[currentIndex]?.key]);

  // Focus management for keyboard and screen reader users.
  const sidebarRef = useRef(null);
  const scrollRef = useRef(null);

  useFitHeight(sidebarRef);
  const statusRef = useRef(null);
  const laterRef = useRef(null); // heading of the "only postponed issues left" view
  // "Show the issues" from the publish check / snackbar: go to the first card.
  useEffect(() => {
    const onFocusFirst = () => {
      setCurrentIndex(0);
      setFocusTitle(true);
    };
    window.addEventListener("bears:focus-first", onFocusFirst);
    return () => window.removeEventListener("bears:focus-first", onFocusFirst);
  }, []);
  const shownKeyRef = useRef(null);
  const markedItemsRef = useRef(0);
  const [focusTitle, setFocusTitle] = useState(false);
  const [focusPager, setFocusPager] = useState(null);
  const [fixedMsg, setFixedMsg] = useState("");

  // When the card on screen disappears (it was fixed) while the user works in
  // the panel, move focus to the next card – or to the status line when none
  // is left – and say how many issues remain. Typing in the canvas is left alone.
  const markedCountRef = useRef(null);
  useEffect(() => {
    // Was the card dismissed ("This is not a problem here") rather than fixed?
    const marked = markedItemsRef.current;
    const wasDismissed = markedCountRef.current !== null && marked > markedCountRef.current;
    markedCountRef.current = marked;
    const shown = shownKeyRef.current;
    const keys = problems.map((p) => p.key);
    if (shown && !keys.includes(shown) && !postponed.has(shown)) {
      const active = document.activeElement;
      const inPanel = !active || active === document.body || sidebarRef.current?.contains(active);
      if (inPanel) {
        // "Fixed. N issues left." becomes part of the element that receives
        // focus (hidden text), so the screen reader reads it together with the
        // new title. A separate live announcement would be cut off by the focus move.
        // With issues left, the card adds its position ("Fixed. 2nd issue of 7: …").
        const done = wasDismissed ? __("Dismissed.", "bears-accessibility") : __("Fixed.", "bears-accessibility");
        setFixedMsg(problems.length || found.length ? done : `${done} ${__("No issues left.", "bears-accessibility")}`);
        if (problems.length) setFocusTitle(true);
        else setTimeout(() => (laterRef.current || statusRef.current)?.focus(), 0);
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
    if (scrollRef.current) scrollRef.current.scrollTop = 0; // new card: start at its top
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
      __("Suggestions in %s", "bears-accessibility"),
      languageName(langInfo.lang),
    );

  // "Fixed": issues seen in this session that are gone now (fixed with BEARS
  // or by hand). Issues marked "not a problem" are NOT counted as fixed.
  const seenRef = useRef(new Map());
  const orderRef = useRef([]); // tracker order, see below
  found.forEach((p) => {
    const d = describeProblem(p);
    seenRef.current.set(p.key, { key: p.key, title: d.title, category: d.category, mark: p.mark || "", severity: p.severity });
  });
  const markedRef = useRef(new Map()); // key → has it disappeared yet?
  const currentKeyRef = useRef(null);
  currentKeyRef.current = problems[currentIndex]?.key || null;
  const [, setMarkTick] = useState(0);
  useEffect(
    () =>
      onMarked(() => {
        if (currentKeyRef.current) markedRef.current.set(currentKeyRef.current, false);
        setMarkTick((n) => n + 1);
      }),
    [],
  );
  const currentKeys = foundKeys;
  // "Show again": once a marked issue is back, it is no longer marked.
  markedRef.current.forEach((gone, k) => {
    if (!currentKeys.has(k)) markedRef.current.set(k, true);
    else if (gone) markedRef.current.delete(k);
  });
  const fixedItems = [...seenRef.current.values()].filter(
    (it) => !currentKeys.has(it.key) && !markedRef.current.has(it.key),
  );
  const doneCount = fixedItems.length;
  const markedItems = useMarkedItems(allBlocks, auditState.dismissed);
  markedItemsRef.current = markedItems.length;

  // The tracker at the top follows the paging order (severity, then place
  // in the document). An issue that is fixed or dismissed keeps its last
  // place and only changes color: green or gray. Issues dismissed in an
  // earlier session have no place yet; they are added, gray, at the end.
  const foundByKey = new Map(found.map((p) => [p.key, p]));
  const order = found.map((p) => p.key);
  orderRef.current.forEach((k, idx, prev) => {
    if (foundByKey.has(k) || !seenRef.current.has(k)) return;
    let j = idx - 1;
    while (j >= 0 && !order.includes(prev[j])) j--;
    order.splice(j < 0 ? 0 : order.indexOf(prev[j]) + 1, 0, k);
  });
  orderRef.current = order;
  const trackerItems = order.map((k) => {
    const it = seenRef.current.get(k);
    const p = foundByKey.get(k);
    let state = "fixed";
    if (p) state = isPostponed(p) ? "later" : "open";
    else if (markedRef.current.has(k)) state = "dismissed";
    return { key: k, severity: it?.severity || p?.severity, title: it?.title, state, problem: p };
  });
  const sessionDismissed = trackerItems.filter((t) => t.state === "dismissed").length;
  for (let i = sessionDismissed; i < markedItems.length; i++) {
    trackerItems.push({ key: `old-dismissed-${i}`, state: "dismissed", title: "" });
  }




  const current = problems[currentIndex];

  const postponeCurrent = () => {
    if (!current) return;
    postpone(current);
    setFixedMsg("");
    const left = problems.length - 1;
    if (left > 0) {
      setCurrentIndex(Math.min(currentIndex, left - 1));
      setFocusTitle(true);
    } else {
      setTimeout(() => laterRef.current?.focus(), 0);
    }
    speak(__("Moved to Fix later. It stays on the to-do list.", "bears-accessibility"), "assertive");
  };
  const resume = (key = null) => {
    const target = key ? found.find((p) => p.key === key) : null;
    resumePostponed(target);
    // The resumed issue(s) come back in their usual order; open the right card.
    const queue = found.filter((p) => (target ? !isPostponed(p) : true));
    const i = key ? Math.max(0, queue.findIndex((p) => p.key === key)) : 0;
    setFixedMsg("");
    setCurrentIndex(i);
    setFocusTitle(true);
  };
  // Step 1 = structure (rules), step 2 = meaning (AI). Counted separately so a
  // clean structure is never presented as "everything is fine".
  const ruleProblems = problems.filter((p) => p.source !== "ai");
  // Every card with an AI badge counts as an AI suggestion (one number, matching the badges).
  const aiCount = found.filter((p) => p.source === "ai" || p.aiAdvice).length;
  return (
    <div className="bears-sidebar" ref={sidebarRef}>
      {/* Summary: what is left and what is done (not a live region: after a fix
          the sidebar announces "Fixed. N unfixed issues left…" once). */}
      <Summary problems={found} done={doneCount} summaryRef={statusRef} fixedMsg={fixedMsg} dismissed={markedItems.length}
        postponedCount={postponedItems.length}
        trackerItems={trackerItems}
        currentKey={current?.key}
        onPick={(p) => {
          const i = problems.findIndex((q) => q.key === p.key);
          if (i >= 0) goTo(i, null);
        }}
        settingsUrl={settings.ai.canManage ? settings.ai.settingsUrl : null}
      />

      {/* Step 2: meaning – AI, on request. */}
      {/* With nothing left to fix, the AI check moves into the "all clear" view below. */}
      {found.length > 0 &&
        (isAiAvailable() ? <AuditPanel doc={auditDoc} aiCount={aiCount} langNote={langLine} /> : <MeaningUnavailable aiCount={aiCount} />)}

      {/* Fixed: the arrows always stay in the same place. */}
      {current && (
        <IssueNav
          problem={current}
          index={currentIndex}
          total={problems.length}
          onPrev={() => goTo(Math.max(0, currentIndex - 1), "prev")}
          onNext={() => goTo(Math.min(problems.length - 1, currentIndex + 1), "next")}
          focusPager={focusPager}
          onPagerFocused={() => setFocusPager(null)}
          onLater={postponeCurrent}
        />
      )}

      {/* Only this part scrolls; the summary, the AI check and the arrows stay
          in place, and so does the card's action bar below it. */}
      <div className="bears-sidebar__scroll" ref={scrollRef}>

      {current && (
        <IssueCard
          problem={current}
          total={problems.length}
          focusTitle={focusTitle}
          onTitleFocused={() => setFocusTitle(false)}
          fixedMsg={fixedMsg}
        />
      )}

      {/* Everything left is postponed: say so honestly (no congratulations). */}
      {problems.length === 0 && postponedItems.length > 0 && (
        <LaterLeft count={postponedItems.length} onResume={() => resume()} headingRef={laterRef} />
      )}

      <OtherTasks problems={problems} currentIndex={currentIndex} onSelect={(i) => goTo(i, null)} />

      <LaterList items={postponedItems} onSelect={(key) => resume(key)} open={problems.length === 0} />

      {found.length === 0 && (
        <>
          <AllClear fixed={doneCount} dismissed={markedItems.length} />
          {isAiAvailable() ? (
              <AuditPanel doc={auditDoc} aiCount={aiCount} langNote={langLine} promo />
            ) : (
              <MeaningUnavailable aiCount={aiCount} />
            )}
        </>
      )}

      <DoneList fixed={fixedItems} marked={markedItems} />

      {customHtml && (
        <p className="bears-limits-note">
          {__("BEARS does not check the content of Custom HTML blocks yet, apart from embedded frames.", "bears-accessibility")}
        </p>
      )}

      {found.length === 0 && (
        <p className="bears-limits-note">
          {__("Automated checks cannot detect every accessibility issue.", "bears-accessibility")}
        </p>
      )}
      </div>
    </div>
  );
};

export default SideBar;
