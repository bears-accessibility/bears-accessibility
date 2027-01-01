/**
 * Every visible text of a block, including the ones kept outside the usual
 * rich text attributes (menu item, accordion heading, tab title).
 */
import { getRichTextLocations, setAtPath, toHtml } from "./text";

const EXTRA = {
  "core/button": "text",
  "core/navigation-link": "label",
  "core/navigation-submenu": "label",
  "core/accordion-heading": "title",
  "core/tab-panel": "label",
  "core/file": "fileName",
};

export const textFields = (block) => {
  const fields = getRichTextLocations(block);
  const key = EXTRA[block.name];
  if (key && !fields.some((f) => f.path.join(".") === key)) {
    const html = toHtml(block.attributes?.[key]);
    if (html) fields.push({ path: [key], html });
  }
  return fields;
};

/** Attributes to write after `change(html)` was applied to the given fields. */
export const writeFields = (block, fields, change) => {
  let attributes = {};
  for (const { path, html } of fields) {
    attributes = { ...attributes, ...setAtPath({ ...block.attributes, ...attributes }, path, change(html)) };
  }
  return attributes;
};
