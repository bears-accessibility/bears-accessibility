import * as blockRules from "./rules/BlockRuleCollection";
import { buildDocumentContext } from "./core/context";
import { SEVERITY } from "./core/settings";

/**
 * Runs every rule on every block.
 *
 * Rule contract:
 *   legacy rules  (block, iframeBody[, editorSettings]) => problem | null
 *   context rules (block, iframeBody, ctx)               => problem | problem[] | null
 *                 marked with `Rule.usesContext = true`
 *
 * problem = { what, why, fixComponent, block, severity?, ruleId?, key? }
 * Rules must stay synchronous and cheap: AI results arrive through
 * ctx.audit (batch audits) or inside fix components (on-demand calls).
 */
const SearchForProblems = (blocks, iframeBody, editorSettings, extra = {}) => {
  const problems = [];
  const legacyContext = { lastHeading: 1 };
  const ctx = {
    doc: buildDocumentContext(blocks || [], { postTitle: extra.postTitle || "" }),
    audit: extra.auditState || { runs: {}, results: {}, dismissed: {} },
    editorSettings,
    iframeBody,
  };

  for (const block of blocks || []) {
    for (const ruleName of Object.keys(blockRules)) {
      const ruleFunction = blockRules[ruleName];

      let value = null;
      if (ruleFunction.usesContext) value = ruleFunction(block, iframeBody, ctx);
      else if (ruleName === "HeadingSequence")
        value = ruleFunction(block, iframeBody, legacyContext);
      else if (ruleFunction.length === 3)
        value = ruleFunction(block, iframeBody, editorSettings);
      else value = ruleFunction(block, iframeBody);

      for (const problem of [].concat(value || [])) {
        problems.push({
          severity: SEVERITY.ERROR,
          source: "rule",
          ruleId: ruleName,
          ...problem,
          key: problem.key || `${ruleName}:${block.clientId}`,
        });
      }
    }
  }
  return problems;
};

export default SearchForProblems;
