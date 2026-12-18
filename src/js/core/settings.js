/**
 * Settings injected by PHP (window.bearsAccessibility).
 */
const raw = (typeof window !== "undefined" && window.bearsAccessibility) || {};

export const settings = {
  postId: raw.postId || 0,
  /** Last stored meaning-check results of this post (see audit/persist.js), or null. */
  auditCache: raw.auditCache || null,
  /** "Fix later" marks of this post (see core/postponed.js). */
  postponed: Array.isArray(raw.postponed) ? raw.postponed : [],
  /** "Not a problem here" marks of rule-based checks (see core/reviewed.js). */
  reviewed: Array.isArray(raw.reviewed) ? raw.reviewed : [],
  generalSettingsUrl: raw.generalSettingsUrl || "",
  /** The site title: words in it are names, not abbreviations to explain. */
  siteName: raw.siteName || "",
  lang: {
    site: raw.lang?.site || "",
    post: raw.lang?.post || "",
    ui: raw.lang?.ui || "",
  },
  ai: {
    available: !!raw.ai?.available,
    namespace: raw.ai?.namespace || "bears-accessibility/v1",
    thoroughLanguage: !!raw.ai?.thoroughLanguage,
    autoCheckOnSave: !!raw.ai?.autoCheckOnSave,
    reason: raw.ai?.reason || "",
    canManage: !!raw.ai?.canManage,
    settingsUrl: raw.ai?.settingsUrl || "",
    /** Can a connected model listen to audio? null: not known yet. */
    audio: typeof raw.ai?.audio === "boolean" ? raw.ai.audio : null,
  },
};

export const isAiAvailable = () => settings.ai.available;

/** Problem severities. Only ERROR locks post saving. */
export const SEVERITY = {
  ERROR: "error", // deterministic, certain WCAG failure
  WARNING: "warning", // likely failure, needs human judgement
  SUGGESTION: "suggestion", // AI / heuristic improvement proposal
};

const SEVERITY_RANK = { error: 0, warning: 1, suggestion: 2 };

/**
 * Orders problems by severity (errors first, they block saving), keeping
 * document order within the same severity. Array.prototype.sort is stable.
 */
export const sortBySeverity = (problems) =>
  [...problems].sort(
    (a, b) => (SEVERITY_RANK[a.severity] ?? 3) - (SEVERITY_RANK[b.severity] ?? 3),
  );
