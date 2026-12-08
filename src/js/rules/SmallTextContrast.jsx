import { useState, useEffect } from "@wordpress/element";
import { __ } from "@wordpress/i18n";
import { Button, ColorPicker, Notice } from "@wordpress/components";
import { useDispatch } from "@wordpress/data";
import HighlightBlock from "../HighlightBlock";
import {
  calculateContrast,
  getParentWithBackground,
  suggestAccessibleColor,
} from "../ColorHelper";
import ApplyButton from "../ApplyButton";

const FONT_WEIGHT_BOLD = 700;
const FONT_SIZE_NORMAL = 18 * (4 / 3);
const FONT_SIZE_NORMAL_WHEN_BOLD = 14 * (4 / 3);
const REQUIRED_CONTRAST = 4.5;

const FixComponent = ({
  block,
  iframeBody,
  backgroundColor,
  currentColor,
  fontSize,
  fontWeight,
}) => {
  const { updateBlockAttributes } = useDispatch("core/block-editor");

  const [color, setColor] = useState(currentColor);
  const [smallContrast, setSmallContrast] = useState(false);

  useEffect(() => {
    const contrast = calculateContrast(color, backgroundColor);

    if (
      (fontSize <= FONT_SIZE_NORMAL && fontWeight < FONT_WEIGHT_BOLD) ||
      (fontSize <= FONT_SIZE_NORMAL_WHEN_BOLD && fontWeight >= FONT_WEIGHT_BOLD)
    ) {
      setSmallContrast(contrast < REQUIRED_CONTRAST);
    } else {
      setSmallContrast(false);
    }
  }, [color]);

  return (
    <div>
      <p>
        {__(
          "Change the color of the element to increase its contrast.",
          "bears-accessibility",
        )}
      </p>
      {suggestAccessibleColor(currentColor, backgroundColor, REQUIRED_CONTRAST) && (
        <p>
          <Button
            variant="secondary"
            onClick={() =>
              setColor(suggestAccessibleColor(currentColor, backgroundColor, REQUIRED_CONTRAST))
            }
          >
            {__("Use the closest compliant colour", "bears-accessibility")}
          </Button>
        </p>
      )}
      <ColorPicker
        color={color}
        onChange={(val) => {
          setColor(val);
        }}
      />

      <div
        style={{
          visibility: smallContrast ? "visible" : "hidden",
          marginBottom: "10px",
        }}
      >
        <Notice status="warning" isDismissible={false}>
          {__("The contrast is still too small!", "bears-accessibility")}
        </Notice>
      </div>

      <ApplyButton
        onClick={() => {
          if (block.name == "core/social-links") {
            updateBlockAttributes(block.clientId, {
              ...block.attributes,
              customIconColor: color,
              iconColor: undefined,
              iconColorValue: color,
            });
          } else {
            updateBlockAttributes(block.clientId, {
              ...block.attributes,
              style: {
                ...block.attributes.style,
                elements: {
                  ...block.attributes.style?.elements,
                  link: {
                    color: {
                      ...block.attributes.style?.elements?.link?.color,
                      text: color,
                    },
                  },
                },
                color: { text: color },
              },
              textColor: undefined,
            });
          }

          HighlightBlock(block, iframeBody, false);
        }}
        disabled={smallContrast}
      />
    </div>
  );
};

const SmallTextContrast = (block, iframeBody, editorSettings) => {
  let backgroundColor = null,
    fontWeight = null,
    fontSize = null,
    elementColor = null;

  const isValid = () => {
    const element = iframeBody.querySelector(
      `[data-block="${block.clientId}"]`,
    );
    if (!element || block.name == "core/social-link") return;

    const backgroundElement = getParentWithBackground(element);
    if (!backgroundElement) return;

    const presetColors = editorSettings.colors;
    if (!presetColors) return;

    if (
      block.attributes.style?.color?.background ||
      block.attributes?.customIconBackgroundColor
    ) {
      backgroundColor =
        block.attributes?.style?.color.background ||
        block.attributes?.customIconBackgroundColor;
    } else if (
      block.attributes.backgroundColor ||
      block.attributes?.iconBackgroundColor
    ) {
      backgroundColor = presetColors.find(
        (c) =>
          c.slug == block.attributes.backgroundColor ||
          c.slug == block.attributes?.iconBackgroundColor,
      ).color;
    } else {
      backgroundColor =
        window.getComputedStyle(backgroundElement).backgroundColor;
    }

    if (
      block.attributes.style?.color?.text ||
      block.attributes?.customIconColor
    ) {
      elementColor =
        block.attributes?.style?.color.text ||
        block.attributes?.customIconColor;
    } else if (block.attributes.textColor || block.attributes?.iconColor) {
      elementColor = presetColors.find(
        (c) =>
          c.slug == block.attributes.textColor ||
          c.slug == block.attributes?.iconColor,
      ).color;
    } else {
      elementColor = window.getComputedStyle(element).color;
    }

    fontSize = parseFloat(
      window.getComputedStyle(element).fontSize.replace(/px/g, ""),
    );
    fontWeight = parseInt(window.getComputedStyle(element).fontWeight);
    const contrast = calculateContrast(elementColor, backgroundColor);

    if (
      (fontSize <= FONT_SIZE_NORMAL && fontWeight < FONT_WEIGHT_BOLD) ||
      (fontSize <= FONT_SIZE_NORMAL_WHEN_BOLD && fontWeight >= FONT_WEIGHT_BOLD)
    )
      return contrast < REQUIRED_CONTRAST;

    return;
  };

  if (!isValid()) {
    return null;
  }

  const what = __(
    "Text smaller than 18pt (or bold 14pt) should display a minimum contrast ratio of 4.5:1.",
    "bears-accessibility",
  );
  const why = __(
    "Text is difficult to read without sufficient contrast between the text and the background, especially for those with low vision.",
    "bears-accessibility",
  );

  return {
    what,
    why,
    fixComponent: (
      <FixComponent
        block={block}
        iframeBody={iframeBody}
        backgroundColor={backgroundColor}
        currentColor={elementColor}
        fontSize={fontSize}
        fontWeight={fontWeight}
      />
    ),
    block,
  };
};

export default SmallTextContrast;
