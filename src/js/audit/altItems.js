import { hash, toPlainText } from "../core/text";
import { IMAGE_BLOCKS, isMarkedDecorative } from "../core/registerExtensions";
import { altKeyOf, imageRefOf, isAiReadableImage } from "../rules/image/imageContext";

/* ---------- written text alternatives that do not fit the picture ---------- */

export const altHash = (block) => hash([imageRefOf(block).url || "", block.attributes?.[altKeyOf(block)] || ""]);

export const collectAltItems = (doc) => {
  const items = [];
  const hashes = {};
  for (const block of doc.allBlocks) {
    if (!IMAGE_BLOCKS.includes(block.name) || isMarkedDecorative(block)) continue;
    const { id, url } = imageRefOf(block);
    const alt = String(block.attributes?.[altKeyOf(block)] || "").trim();
    if (!isAiReadableImage(url) || !alt) continue; // a missing text is a rule of its own
    items.push({
      id: block.clientId,
      attachment_id: id || 0,
      url,
      alt,
      caption: toPlainText(block.attributes?.caption),
      heading: doc.nearestHeading(block),
    });
    hashes[block.clientId] = altHash(block);
  }
  return { items, hashes };
};

