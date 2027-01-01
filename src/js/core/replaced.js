/**
 * Cards that another card makes pointless. A problem names their keys in
 * `replaces`, e.g. a wrong text alternative replaces "the text is very long".
 */
export const replacedKeys = (problems) => new Set(problems.flatMap((problem) => problem.replaces || []));

export const withoutReplaced = (problems) => {
  const replaced = replacedKeys(problems);
  return replaced.size ? problems.filter((problem) => !replaced.has(problem.key)) : problems;
};
