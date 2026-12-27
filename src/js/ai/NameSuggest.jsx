/**
 * "Suggest with AI" for the short names of the site editor cards: a menu item,
 * a social icon or a menu. The suggestion only fills the card's text field.
 */
import { useState } from "@wordpress/element";
import { __ } from "@wordpress/i18n";
import AiButton from "./AiButton";
import AiStatus from "./AiStatus";
import { useAiTask } from "./useAiTask";
import { isAiAvailable } from "../core/settings";

const NameSuggest = ({ payload, onSuggestion, describe, isVague }) => {
  const [unknown, setUnknown] = useState(false);
  const ai = useAiTask("short-name");
  if (!isAiAvailable()) return null;
  const suggest = async (force = false) => {
    const result = await ai.run(payload(), { force });
    if (!result) return;
    // A vague name would not solve anything: better an empty field.
    const useless = !result.name || !!isVague?.(result.name);
    setUnknown(useless);
    if (!useless) onSuggestion(result.name);
  };
  return (
    <>
      <AiButton
        describe={describe}
        onClick={() => suggest(!!ai.result)}
        busy={ai.status === "loading"}
        done={!!ai.result && !unknown}
      >
        {__("Suggest a name with AI", "bears-accessibility")}
      </AiButton>
      {unknown && (
        <p className="bears-ai-reason" role="status">
          {__("The AI could not tell where this leads. Write the name yourself.", "bears-accessibility")}
        </p>
      )}
      {ai.result?.reason && <p className="bears-ai-reason">{ai.result.reason}</p>}
      <AiStatus loadingText={__("Writing a name…", "bears-accessibility")} {...ai} onRetry={() => suggest(true)} />
    </>
  );
};

export default NameSuggest;
