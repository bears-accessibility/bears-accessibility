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
import { flashesPerSecond, loopedFrames } from "./checks18";

const MAX_FRAMES = 300;
const SIZE = 24;

/** sRGB pixel values to relative luminance (WCAG). */
const luminance = (data) => {
  const linear = (v) => (v <= 10 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  const out = new Float32Array(data.length / 4);
  for (let i = 0; i < out.length; i++) {
    out[i] = 0.2126 * linear(data[i * 4]) + 0.7152 * linear(data[i * 4 + 1]) + 0.0722 * linear(data[i * 4 + 2]);
  }
  return out;
};

/** A plain frame of one color shows nothing. */
export const isBlankFrame = (data) => {
  const lum = luminance(data);
  const mean = lum.reduce((sum, v) => sum + v, 0) / lum.length;
  return lum.reduce((sum, v) => sum + (v - mean) ** 2, 0) / lum.length < 0.0005;
};

/** Flashes per second of a GIF, or null where the browser cannot decode frames. */
const countFlashes = async (buffer, { frames: frameCount, infinite, duration }) => {
  if (!window.ImageDecoder) return null;
  const decoder = new window.ImageDecoder({ data: buffer, type: "image/gif" });
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const frames = [];
  for (let i = 0; i < Math.min(frameCount, MAX_FRAMES); i++) {
    const { image } = await decoder.decode({ frameIndex: i });
    context.clearRect(0, 0, SIZE, SIZE);
    context.drawImage(image, 0, 0, SIZE, SIZE);
    frames.push({ lum: luminance(context.getImageData(0, 0, SIZE, SIZE).data), duration: (image.duration || 100000) / 1e6 });
    image.close();
  }
  decoder.close();
  // A short animation flashes by being repeated: follow it for two seconds.
  return flashesPerSecond(loopedFrames(frames, infinite ? 2 : Math.min(2, duration)));
};

/**
 * The frames of a GIF, for choosing the still picture: `start` is the first
 * frame that is not blank (frame 1 if all are), `draw(i)` returns frame i on a
 * canvas. Null where the browser cannot decode frames.
 */
export const gifFrames = async (url) => {
  if (!window.ImageDecoder) return null;
  const response = await fetch(url, { credentials: "same-origin" });
  if (!response.ok) return null;
  const decoder = new window.ImageDecoder({ data: await response.arrayBuffer(), type: "image/gif" });
  await decoder.tracks.ready;
  await decoder.completed;
  const count = Math.min(decoder.tracks.selectedTrack?.frameCount || 1, MAX_FRAMES);
  const draw = async (index) => {
    const { image } = await decoder.decode({ frameIndex: index });
    const canvas = document.createElement("canvas");
    canvas.width = image.displayWidth;
    canvas.height = image.displayHeight;
    canvas.getContext("2d").drawImage(image, 0, 0);
    image.close();
    return canvas;
  };
  const small = document.createElement("canvas");
  small.width = SIZE;
  small.height = SIZE;
  const context = small.getContext("2d", { willReadFrequently: true });
  let start = 0;
  for (let i = 0; i < count; i++) {
    const frame = await draw(i);
    context.clearRect(0, 0, SIZE, SIZE);
    context.drawImage(frame, 0, 0, SIZE, SIZE);
    if (!isBlankFrame(context.getImageData(0, 0, SIZE, SIZE).data)) {
      start = i;
      break;
    }
  }
  return { count, start, draw };
};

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
    .then(async (buf) => {
      const timing = gifTiming(new Uint8Array(buf));
      if (timing && timing.frames > 1) {
        try {
          timing.flashes = await countFlashes(buf.slice(0), timing);
        } catch (e) {
          timing.flashes = null;
        }
      }
      finish(url, timing);
    })
    .catch(() => finish(url, "unknown"));
  return undefined;
};
