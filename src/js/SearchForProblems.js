import * as blockRules from "./rules/BlockRuleCollection";
import { buildDocumentContext } from "./core/context";
import { SEVERITY } from "./core/settings";
import { isTemplateType } from "./core/editorContext";

/** Blocks filled in by WordPress: BEARS cannot know which headings they bring. */
const UNKNOWN_CONTENT = new Set(["core/post-content", "core/query"]);
/** Blocks that are a heading on the page without being a Heading block. */
const TITLE_BLOCKS = new Set(["core/site-title", "core/post-title", "core/query-title"]);

/**
 * Runs every rule on every block.
 *
 * Rule contract:
 *   legacy rules  (block, iframeBody[, editorSettings]) => problem | null
 *   context rules (block, iframeBody, ctx)               => problem | problem[] | null
 *                 marked with `Rule.usesContext = true`
 *
 * problem = { what, why, fixComponent, block, severity?, ruleId?, key? }
 * `Rule.scope` limits where a rule runs: ["content"] (posts and pages) or
 * ["template"] (templates, template parts, menus, patterns). No scope: both.
 *
 * Rules must stay synchronous and cheap: AI results arrive through
 * ctx.audit (batch audits) or inside fix components (on-demand calls).
 */
const SearchForProblems = (blocks, iframeBody, editorSettings, extra = {}) => {
  const problems = [];
  const editorContext = isTemplateType(extra.postType) ? "template" : "content";
  // In a template the heading above the first one is not known.
  const legacyContext = { lastHeading: editorContext === "template" ? null : 1 };
  const ctx = {
    doc: buildDocumentContext(blocks || [], { postTitle: extra.postTitle || "" }),
    audit: extra.auditState || { runs: {}, results: {}, dismissed: {} },
    editorSettings,
    iframeBody,
    editorContext,
    postType: extra.postType || "",
    site: extra.site || { name: "", logo: null, menus: {}, areas: {} },
  };

  for (const block of blocks || []) {
    if (editorContext === "template") {
      const level = block.attributes?.level ?? (block.name === "core/site-title" ? 1 : 2);
      if (UNKNOWN_CONTENT.has(block.name)) legacyContext.lastHeading = null;
      else if (TITLE_BLOCKS.has(block.name) && level > 0) {
        legacyContext.lastHeading = level;
        legacyContext.lastHeadingText = "…"; // the title is filled in by WordPress
      }
    }
    for (const ruleName of Object.keys(blockRules)) {
      const ruleFunction = blockRules[ruleName];
      if (ruleFunction.scope && !ruleFunction.scope.includes(editorContext)) continue;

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
