/** Blocks that are a heading on the published page. */
export const isHeadingBlock = (block) => block.name === "core/heading" || block.name === "core/accordion-heading";

export const headingContent = (block) =>
  block.name === "core/accordion-heading" ? block.attributes.title : block.attributes.content;
