/**
 * Whether a GIF is animated, found by reading the file once (frame count).
 * Rules must stay synchronous, so this starts the download and answers
 * "not known yet"; when the answer arrives, listeners are told and the
 * sidebar checks again.
 *
 * Results: a gifTiming() object ({ frames, pass, infinite, duration }),
 * false (not a GIF), "unknown" (could not be read, e.g. an image on another
 * site that does not allow it), undefined (pending).
 */
import { gifTiming, isGifUrl } from "./contentChecks";

const results = new Map();
const listeners = new Set();

export const onGifChecked = (callback) => {
  listeners.add(callback);
  return () => listeners.delete(callback);
};

const finish = (url, value) => {
  results.set(url, value);
  listeners.forEach((cb) => cb(url, value));
};

export const animatedGif = (url) => {
  if (!isGifUrl(url)) return false;
  if (results.has(url)) return results.get(url);
  results.set(url, undefined);
  fetch(url, { credentials: "same-origin" })
    .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
    .then((buf) => finish(url, gifTiming(new Uint8Array(buf))))
    .catch(() => finish(url, "unknown"));
  return undefined;
};
