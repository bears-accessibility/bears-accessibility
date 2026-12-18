/**
 * React hook for on-demand (single item) AI tasks used in fix components.
 */
import { useState, useRef, useEffect, useCallback } from "@wordpress/element";
import { runAiTask, describeError } from "./client";

export const useAiTask = (task) => {
  const [state, setState] = useState({ status: "idle", result: null, error: null, retry: 0 });
  const controller = useRef(null);

  useEffect(() => () => controller.current?.abort(), []);

  const run = useCallback(
    async (payload, { force = false } = {}) => {
      controller.current?.abort();
      controller.current = new AbortController();
      setState({ status: "loading", result: null, error: null, retry: 0 });
      try {
        const result = await runAiTask(task, payload, {
          signal: controller.current.signal,
          force,
          onRetry: (n) => setState((s) => ({ ...s, retry: n })),
        });
        setState({ status: "done", result, error: null, retry: 0 });
        return result;
      } catch (error) {
        if (error?.name === "AbortError") return null;
        setState({
          status: "error",
          result: null,
          code: error?.code || "",
          error: describeError(error),
          fatal: !!error?.data?.model_unavailable || error?.data?.status === 501,
          retry: 0,
        });
        return null;
      }
    },
    [task],
  );

  const cancel = () => {
    controller.current?.abort();
    setState({ status: "idle", result: null, error: null, retry: 0 });
  };

  return { ...state, run, cancel };
};
