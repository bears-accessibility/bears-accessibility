/**
 * Client for /bears-accessibility/v1/ai/{task}.
 *
 *  - queue: max 2 parallel requests (avoids self-inflicted 429/503 bursts)
 *  - retry: exponential backoff with jitter on 429/502/503/504/network errors
 *  - cache: identical requests in the same editing session are answered
 *           from memory (the server additionally caches in transients)
 */
import apiFetch from "@wordpress/api-fetch";
import { __, sprintf } from "@wordpress/i18n";
import { settings } from "../core/settings";
import { hash } from "../core/text";

const MAX_PARALLEL = 2;
const RETRY_DELAYS_MS = [2000, 6000]; // => 3 attempts in total
const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);

const cache = new Map();
const inflight = new Map();
const queue = [];
let running = 0;

const sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(t);
      reject(new DOMException("Aborted", "AbortError"));
    });
  });

const isRetryable = (error) =>
  error?.data?.retryable === true ||
  RETRYABLE_STATUS.has(error?.data?.status) ||
  error?.code === "fetch_error" ||
  error?.code === "invalid_json";

const pump = () => {
  while (running < MAX_PARALLEL && queue.length) {
    const job = queue.shift();
    running++;
    job().finally(() => {
      running--;
      pump();
    });
  }
};

const enqueue = (fn) =>
  new Promise((resolve, reject) => {
    queue.push(() => fn().then(resolve, reject));
    pump();
  });

/** Human readable error for the sidebar. */
export const describeError = (error) => {
  const tried = (error?.data?.tried || []).join(" · ");
  const message = describeErrorText(error);
  return tried
    ? `${message} ${sprintf(
        /* translators: %s: list of tried AI models */
        __("Tried: %s", "bears-accessibility"),
        tried,
      )}`
    : message;
};

const describeErrorText = (error) => {
  const status = error?.data?.status;
  if (error?.data?.model_unavailable)
    return __(
      "The AI model has been retired by the provider and BEARS found no working replacement. Choose an available model in Settings → Connectors or in the BEARS model list.",
      "bears-accessibility",
    );
  if (status === 501) return error.message || __("AI is not configured.", "bears-accessibility");
  if (status === 503)
    return __("The AI model is overloaded right now (503). Please try again in a minute.", "bears-accessibility");
  if (status === 429)
    return __("Too many AI requests (rate limit). Please wait a little.", "bears-accessibility");
  if (status === 504)
    return __("The AI service did not answer in time (timeout).", "bears-accessibility");
  if (status === 422) return error.message;
  return error?.message || __("The AI request failed.", "bears-accessibility");
};

/**
 * @param {string} task    Task slug, e.g. "alt-text", "audit-links".
 * @param {Object} payload JSON body.
 * @param {{signal?: AbortSignal, onRetry?: Function, force?: boolean}} options
 */
export const runAiTask = (task, payload, { signal, onRetry, force = false } = {}) => {
  const key = `${task}:${hash(payload)}`;
  if (!force && cache.has(key)) return Promise.resolve(cache.get(key));
  if (!force && inflight.has(key)) return inflight.get(key);

  const attempt = async () => {
    for (let i = 0; ; i++) {
      try {
        return await apiFetch({
          path: `/${settings.ai.namespace}/ai/${task}`,
          method: "POST",
          data: { ...payload, ui_lang: settings.lang.ui || undefined, post_id: settings.postId || undefined },
          signal,
        });
      } catch (error) {
        if (error?.name === "AbortError" || i >= RETRY_DELAYS_MS.length || !isRetryable(error)) {
          throw error;
        }
        const delay = RETRY_DELAYS_MS[i] * (0.75 + Math.random() * 0.5);
        onRetry?.(i + 1, error);
        await sleep(delay, signal);
      }
    }
  };

  const promise = enqueue(attempt)
    .then((result) => {
      cache.set(key, result);
      return result;
    })
    .finally(() => inflight.delete(key));

  inflight.set(key, promise);
  return promise;
};
