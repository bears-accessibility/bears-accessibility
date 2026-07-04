import * as blockRules from "./rules/BlockRuleCollection";

const SearchForProblems = (blocks, iframeBody, editorSettings) => {
  let blockArray = [];
  let context = { lastHeading: 1 };
  for (const block of blocks) {
    for (const ruleName of Object.keys(blockRules)) {
      const ruleFunction = blockRules[ruleName];

      let value = null;
      if (ruleName == "HeadingSequence")
        value = ruleFunction(block, iframeBody, context);
      else if (ruleFunction.length === 3)
        value = ruleFunction(block, iframeBody, editorSettings);
      else value = ruleFunction(block, iframeBody);

      if (value) blockArray.push(value);
    }
  }
  return blockArray;
};

export default SearchForProblems;
