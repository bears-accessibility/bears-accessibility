import { createBlock } from "@wordpress/blocks";

/** A block spec ({ name, attributes, innerBlocks }) as an editor block. */
export const toBlock = ({ name, attributes, innerBlocks }) => createBlock(name, attributes, innerBlocks.map(toBlock));
