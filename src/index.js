import { __ } from "@wordpress/i18n";
import { PluginSidebar } from "@wordpress/editor";
import { registerPlugin } from "@wordpress/plugins";
import { useSelect } from "@wordpress/data";
import CleanUpComponent from "./js/CleanUpComponent";
import SideBar from "./js/SideBar";

const BearsAccessibilityRepairSystem = () => {
  const isOpen = useSelect((select) =>
    select("core/edit-post").isPluginSidebarOpened(),
  );

  const iframeBody = document.querySelector("iframe")?.contentDocument.body;

  return (
    <PluginSidebar
      name="bears-accessibility"
      title={__("Block Editor Accessibility Repair System (BEARS)", "bears-accessibility")}
      icon={"universal-access-alt"}
    >
      {(isOpen && iframeBody && <SideBar iframeBody={iframeBody} />) ||
        (iframeBody && <CleanUpComponent iframeBody={iframeBody} />)}
    </PluginSidebar>
  );
};

registerPlugin("bears-accessibility", {
  render: BearsAccessibilityRepairSystem,
});
