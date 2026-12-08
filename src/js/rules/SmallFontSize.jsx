import { useEffect, useState } from "@wordpress/element";
import { __ } from "@wordpress/i18n";
import { FontSizePicker, Notice } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import HighlightBlock from "../HighlightBlock";
import { SEVERITY } from "../core/settings";
import ApplyButton from "../ApplyButton";

const convertFontSizeToPx = (fontSize, element) => {
  if (typeof fontSize === "number") return fontSize;
  const value = parseFloat(fontSize);

  const rootFontSize = parseFloat(
    window.getComputedStyle(document.documentElement).fontSize,
  );

  const parentFontSize = parseFloat(
    window.getComputedStyle(element.parentElement).fontSize,
  );

  if (fontSize.endsWith("px")) return value;
  if (fontSize.endsWith("rem")) return value * rootFontSize;
  if (fontSize.endsWith("em")) return value * parentFontSize;
  if (fontSize.endsWith("vw")) return (value * window.innerWidth) / 100;
  if (fontSize.endsWith("vh")) return (value * window.innerHeight) / 100;
  return null;
};

/** Default suggestion: 16 px, the usual browser body text size. */
const READABLE_SIZE = "16px";

const FixComponent = ({
  block,
  iframeBody,
  currentFontSize,
  presetFontSizes,
  element,
}) => {
  // Start from a readable body size, so one click on Apply fixes it
  // (starting from the failing size left Apply disabled).
  const [fontSize, setFontSize] = useState(READABLE_SIZE);
  const [smallFontSize, setSmallFontSize] = useState(false);

  const { updateBlockAttributes } = useDispatch("core/block-editor");

  useEffect(() => {
    if (convertFontSizeToPx(fontSize, element) < 12) {
      setSmallFontSize(true);
    } else {
      setSmallFontSize(false);
    }
  }, [fontSize]);

  return (
    <div>
      <FontSizePicker
        value={fontSize}
        // The slider can return a bare number: store it with a unit.
        onChange={(value) => setFontSize(typeof value === "number" ? `${value}px` : value)}
        withSlider={true}
        withReset={false}
        fontSizes={presetFontSizes}
      />
      <div
        style={{
          visibility: smallFontSize ? "visible" : "hidden",
          margin: "10px 0",
        }}
      >
        <Notice status="warning" isDismissible={false}>
          {__("The font size is too small!", "bears-accessibility")}
        </Notice>
      </div>

      <ApplyButton
        disabled={smallFontSize}
        onClick={() => {
          updateBlockAttributes(block.clientId, {
            ...block.attributes,
            style: {
              ...block.attributes.style,
              typography: {
                ...block.attributes.style?.typography,
                fontSize,
              },
            },
          });

          HighlightBlock(block, iframeBody, false);
        }}
      />
    </div>
  );
};

const SmallFontSize = (block, iframeBody, editorSettings) => {
  let fontSize;
  const presetFontSizes = editorSettings.fontSizes;
  if (!presetFontSizes) return;

  const element = iframeBody.querySelector(`[data-block="${block.clientId}"]`);

  if (!element) return;

  const isValid = () => {
    if (block.attributes?.fontSize) {
      fontSize = presetFontSizes.find(
        (f) => f.slug == block.attributes.fontSize,
      ).size;
    } else if (block.attributes?.style?.typography?.fontSize) {
      fontSize = block.attributes.style.typography.fontSize;
    } else {
      return;
    }
    fontSize = convertFontSizeToPx(fontSize, element);
    if (fontSize < 12) return true;
  };

  if (!isValid()) {
    return null;
  }

  const what = __(
    "No text should be smaller than 9pt (12 px) and body text should be at least 12 points (pt), or around 16 pixels (px)",
    "bears-accessibility",
  );
  const why = __(
    "Users with visual impairments may struggle to read very small text, so setting a minimum font size ensures that everyone, including those with disabilities, can access the content.",
    "bears-accessibility",
  );

  return {
    severity: SEVERITY.WARNING,
    what,
    why,
    fixComponent: (
      <FixComponent
        block={block}
        iframeBody={iframeBody}
        currentFontSize={fontSize}
        presetFontSizes={presetFontSizes}
        element={element}
      />
    ),
    block,
  };
};

export default SmallFontSize;
