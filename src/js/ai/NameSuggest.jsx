/**
 * "Suggest with AI" for the short names of the site editor cards: a menu item,
 * a social icon or a menu. The suggestion only fills the card's text field.
 */
import { useState } from "@wordpress/element";
import { __ } from "@wordpress/i18n";
import AiButton from "./AiButton";
import AiStatus from "./AiStatus";
import AiNotFound from "./AiNotFound";
import { useAiTask } from "./useAiTask";
import { isAiAvailable } from "../core/settings";

const NameSuggest = ({ payload, onSuggestion, describe, isVague, label, notFound, loading }) => {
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
        {label || __("Suggest a name with AI", "bears-accessibility")}
      </AiButton>
      {unknown && ai.status === "done" && (
        <AiNotFound>{notFound || __("The AI could not tell where this leads. Write the name yourself.", "bears-accessibility")}</AiNotFound>
      )}
      {ai.result?.reason && <p className="bears-ai-reason">{ai.result.reason}</p>}
      <AiStatus loadingText={loading || __("Writing a name…", "bears-accessibility")} {...ai} empty={unknown} onRetry={() => suggest(true)} />
    </>
  );
};

export default NameSuggest;
