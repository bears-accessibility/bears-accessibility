import { __ } from "@wordpress/i18n";
import { PanelBody, Button } from "@wordpress/components";
import { useState, useEffect, useMemo, useRef } from "@wordpress/element";
import SearchForProblems from "./SearchForProblems";
import { useSelect, useDispatch } from "@wordpress/data";
import HighlightBlock from "./HighlightBlock";
import "../index.scss";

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

  const problems = useMemo(
    () => SearchForProblems(allBlocks, iframeBody, editorSettings),
    [allBlocks]
  );

  const showNextButton = currentIndex < problems?.length - 1;
  const showPrevButton = currentIndex > 0;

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

    if (problems?.length > 0) {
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
  }, [problems.length]);

  useEffect(() => {
    if (problems.length === 0 || currentIndex > problems.length - 1) return;
    problems.forEach((problem) =>
      HighlightBlock(problem.block, iframeBody, false)
    );

    HighlightBlock(problems[currentIndex].block, iframeBody, true);
  }, [currentIndex, problems.length]);

  return (
    <PanelBody>
      {(problems.length > 0 && currentIndex < problems.length && (
        <>
          <h2>
            {__("Issue", "bears-accessibility")} {currentIndex + 1}/{problems.length}
          </h2>
          <h2>{__("What", "bears-accessibility")}</h2>
          <p>{problems[currentIndex].what}</p>
          <h2>{__("Why", "bears-accessibility")}</h2>
          <p>{problems[currentIndex].why}</p>
          <h2>{__("Fix", "bears-accessibility")}</h2>
          {problems[currentIndex].fixComponent}
          <section>
            <Button
              disabled={!showPrevButton}
              variant="secondary"
              onClick={() => setCurrentIndex(currentIndex - 1)}
            >
              {__("Previous", "bears-accessibility")}
            </Button>
            <Button
              variant="secondary"
              onClick={() =>
                HighlightBlock(problems[currentIndex].block, iframeBody, true)
              }
            >
              {__("Show block", "bears-accessibility")}
            </Button>
            <Button
              disabled={!showNextButton}
              variant="secondary"
              onClick={() => setCurrentIndex(currentIndex + 1)}
            >
              {__("Next", "bears-accessibility")}
            </Button>
          </section>
        </>
      )) || <h2>{__("No accessibility issues found.", "bears-accessibility")}</h2>}
    </PanelBody>
  );
};

export default SideBar;
