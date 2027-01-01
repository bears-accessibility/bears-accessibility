/**
 * When "This is not a problem here" is the right answer, per card: one sentence
 * shown right above the button, so the editor knows when to choose it.
 */
import { __ } from "@wordpress/i18n";
import { Button } from "@wordpress/components";
import SeverityIcon from "./SeverityIcon";

const WHEN = {
  ImgAltLength: () => __("If the image is complex (for example a chart or a map) and every part matters:", "bears-accessibility"),
  SensoryInstructions: () => __("If the sentence already names it and BEARS did not recognize the name:", "bears-accessibility"),
  PossibleList: () => __("If the lines are not a list, for example a poem or an address:", "bears-accessibility"),
  UnderlinedText: () => __("If the underline is the usual mark here, for example for a book title:", "bears-accessibility"),
  JustifiedText: () => __("If the text is short and has to match a printed version:", "bears-accessibility"),
  PdfContent: () => __("If the PDF is accessible, or it is a form or a print version of text that is already here:", "bears-accessibility"),
  BrokenAnchor: () => __("If the theme or a plugin creates this place on the published page:", "bears-accessibility"),
  ColorOnly: () => __("If the color is only decoration:", "bears-accessibility"),
  ImageTextContrast: () => __("If the text is large and readable where it actually lies on the picture:", "bears-accessibility"),
  SmallTargets: () => __("If the icons have enough space around them:", "bears-accessibility"),
  VideoDescription: () => __("If everything important in the picture is also said aloud:", "bears-accessibility"),
  MovingMedia: () => __("If the movement stops within 5 seconds or visitors can pause it in another way:", "bears-accessibility"),
  VideoCaptions: () => __("If the video has no speech and no important sounds:", "bears-accessibility"),
  Abbreviations: () => __("If it is a name (for example a brand or a product), not an abbreviation:", "bears-accessibility"),
  TableCaption: () => __("If the heading right above the table already says what it is about:", "bears-accessibility"),
  HeadingLength: () => __("If the heading is an official name that cannot be shortened:", "bears-accessibility"),
  SectionHeadings: () => __("If it is one continuous piece, for example a letter or a story:", "bears-accessibility"),
  AudioTranscript: () => __("If the transcript is somewhere else, for example on a page the text links to:", "bears-accessibility"),
  ReadingLevel: () => __("If the text is written for experts and the technical terms are needed:", "bears-accessibility"),
  FeaturedImage: () => __("If the picture is only decoration:", "bears-accessibility"),
  MissingBlock: () => __("If you have checked this part yourself:", "bears-accessibility"),
  MoreLink: () => __("If the title of the post stands right above the link:", "bears-accessibility"),
  "link:filename": () => __("If this is the real name of the file and visitors know it:", "bears-accessibility"),
  "link:noname": () => __("If the text next to it already names the file:", "bears-accessibility"),
  "link:symbol": () => __("If the text around the link makes clear where the symbol leads:", "bears-accessibility"),
  "link:generic": () => __("If the sentence makes clear where the link goes and the wording cannot be better:", "bears-accessibility"),
  "link:short": () => __("If the sentence makes clear where the link goes and the wording cannot be better:", "bears-accessibility"),
  "link:url": () => __("If the address itself is the information, for example to write down or remember:", "bears-accessibility"),
  "link:duplicate": () => __("If these links lead to the same content at different addresses:", "bears-accessibility"),
  "link:file": () => __("If the text around the link already says that it is a file and of what type:", "bears-accessibility"),
  "link:new_tab": () => __("If the text already says that the link opens in a new tab:", "bears-accessibility"),
  "language:part": () => __("If it is a borrowed word or a name, not a sentence in another language:", "bears-accessibility"),
  "language:page": () => __("If only this post is in another language and the site language stays:", "bears-accessibility"),
  "heading:vague": () => __("If the section really has mixed content and there is no better summary:", "bears-accessibility"),
  "heading:not_heading": () => __("If this text really starts a new section:", "bears-accessibility"),
  "heading:should_be_heading": () => __("If it is only emphasis, not the start of a new section:", "bears-accessibility"),
  PossibleHeading: () => __("If it is only emphasis, not the start of a new section:", "bears-accessibility"),
  TemplatePartArea: () => __("If a group around it is already marked as the header or footer:", "bears-accessibility"),
  "menu:generic": () => __("If this is the real name of the page and visitors know what it means:", "bears-accessibility"),
  "menu:url": () => __("If the address itself is the information, for example to write down or remember:", "bears-accessibility"),
  "menu:duplicate": () => __("If these links lead to the same content at different addresses:", "bears-accessibility"),
  PageTitle: () => __("If this title is intentional and the first sentence says what the page is about:", "bears-accessibility"),
};

export const notProblemWhen = (kind) => (WHEN[kind] ? WHEN[kind]() : "");

export const NotProblemWhen = ({ kind }) => {
  const text = notProblemWhen(kind);
  return text ? <p className="bears-not-problem-when">{text}</p> : null;
};

/**
 * The same "not a problem" block on every card: the one-sentence condition,
 * then a gray secondary button (never blue: the fix is the primary action).
 */
export const NotProblem = ({ kind, onClick }) => (
  // At the end of the card content, above the sticky AI line and buttons
  // (kept out of the sticky part, so the fields have room).
  <>
    <div className="bears-not-problem">
      <NotProblemWhen kind={kind} />
      <Button variant="secondary" className="bears-not-problem__button" onClick={onClick} __next40pxDefaultSize>
        {/* The icon of the "Dismissed" list: this is where the card goes. */}
      <SeverityIcon severity="dismissed" size={14} />
      {__("This is not a problem here", "bears-accessibility")}
      </Button>
    </div>
  </>
);
