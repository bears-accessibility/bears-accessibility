import { __ } from "@wordpress/i18n";
import { PluginSidebar } from "@wordpress/editor";
import { registerPlugin } from "@wordpress/plugins";
import { useSelect } from "@wordpress/data";
import { useEffect, useState } from "@wordpress/element";
import "./js/core/registerExtensions";
import "./js/audit/store";
import CleanUpComponent from "./js/CleanUpComponent";
import SideBar from "./js/SideBar";
import PublishCheck from "./js/PublishCheck";

/** Body of the editor canvas iframe, or null (code editor, not loaded yet). */
const findCanvasBody = () => {
  const frame =
    document.querySelector('iframe[name="editor-canvas"]') ||
    document.querySelector("iframe");
  const body = frame?.contentDocument?.body;
  return body && body.childElementCount ? body : null;
};

/**
 * Tracks the canvas body. The iframe is destroyed in the code editor and
 * recreated when switching back, so a one-off querySelector goes stale and
 * the sidebar stayed empty until the next re-render (e.g. saving).
 */
const useCanvasBody = (mode) => {
  const [body, setBody] = useState(findCanvasBody);

  useEffect(() => {
    let frame = null;
    const update = () => {
      const next = findCanvasBody();
      setBody((prev) => (prev === next ? prev : next));
    };
    const onLoad = () => update();
    const watchFrame = () => {
      const f = document.querySelector('iframe[name="editor-canvas"]') || document.querySelector("iframe");
      if (f !== frame) {
        frame?.removeEventListener("load", onLoad);
        frame = f;
        frame?.addEventListener("load", onLoad);
      }
      update();
    };
    const observer = new MutationObserver(watchFrame);
    observer.observe(document.body, { childList: true, subtree: true });
    watchFrame();
    // The iframe's body is filled after it is attached; poll briefly.
    const timer = setInterval(update, 500);
    return () => {
      observer.disconnect();
      clearInterval(timer);
      frame?.removeEventListener("load", onLoad);
    };
  }, [mode]);

  return body && body.isConnected ? body : null;
};

const BearsAccessibilityRepairSystem = () => {
  // Works in the post editor and, without crashing, in the site editor
  // (where the "core/edit-post" store does not exist).
  const { isOpen, mode, postType } = useSelect((select) => {
    const editPost = select("core/edit-post");
    const area = select("core/interface")?.getActiveComplementaryArea?.("core");
    return {
      isOpen: editPost?.isPluginSidebarOpened?.() ?? area === "bears-accessibility/bears-accessibility",
      mode: select("core/editor").getEditorMode?.() ?? editPost?.getEditorMode?.(),
      postType: select("core/editor").getCurrentPostType?.(),
    };
  });

  const iframeBody = useCanvasBody(mode);
  const codeEditor = mode === "text";
  // Templates, template parts, navigation: not checked yet (planned).
  const isTemplate = /^wp_(template|template_part|navigation)$/.test(postType || "");

  if (isTemplate) {
    return (
      <PluginSidebar name="bears-accessibility" title={__("BEARS Accessibility", "bears-accessibility")} icon={"universal-access-alt"}>
        <p className="bears-code-editor-note">
          {__("BEARS checks posts and pages. Checking templates and template parts is planned for a later version.", "bears-accessibility")}
        </p>
      </PluginSidebar>
    );
  }

  return (
    <>
    <PublishCheck iframeBody={iframeBody} />
    <PluginSidebar
      name="bears-accessibility"
      title={__("BEARS Accessibility", "bears-accessibility")}
      icon={"universal-access-alt"}
    >
      {isOpen && codeEditor && (
        <p className="bears-code-editor-note">
          {__("BEARS checks the content in the visual editor. Switch back to the visual editor to see the issues.", "bears-accessibility")}
        </p>
      )}
      {!codeEditor &&
        ((isOpen && iframeBody && <SideBar iframeBody={iframeBody} />) ||
          (iframeBody && <CleanUpComponent iframeBody={iframeBody} />))}
    </PluginSidebar>
    </>
  );
};

registerPlugin("bears-accessibility", {
  render: BearsAccessibilityRepairSystem,
});
