/**
 * Sound of a video → short WAV pieces for the AI, and its answers → one WebVTT
 * captions file. Pure functions first (unit tested), the browser part last.
 */
export const RATE = 16000;
export const PIECE_SECONDS = 120;

/**
 * Where to cut the samples into pieces of at most `piece` seconds: at the
 * quietest point of the last five seconds, so that no word is split.
 */
export const cutPoints = (samples, rate = RATE, piece = PIECE_SECONDS) => {
  const cuts = [0];
  const window = Math.round(rate / 10);
  let start = 0;
  while (samples.length - start > piece * rate) {
    const end = start + piece * rate;
    let best = end;
    let quietest = Infinity;
    for (let from = Math.max(start + window, end - 5 * rate); from + window <= end; from += window) {
      let sum = 0;
      for (let i = from; i < from + window; i++) sum += Math.abs(samples[i]);
      if (sum < quietest) {
        quietest = sum;
        best = from + Math.round(window / 2);
      }
    }
    cuts.push(best);
    start = best;
  }
  cuts.push(samples.length);
  return cuts;
};

/** 16-bit mono WAV file of samples in -1…1. */
export const encodeWav = (samples, rate = RATE) => {
  const view = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return new Uint8Array(view.buffer);
};

const stamp = (seconds) => {
  const ms = Math.round(seconds * 1000);
  const pad = (n, w = 2) => String(n).padStart(w, "0");
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)}.${pad(ms % 1000, 3)}`;
};

/** Cues [{ start, end, text }] as a WebVTT file. */
export const toVtt = (cues) =>
  `WEBVTT\n\n${[...cues]
    .sort((a, b) => a.start - b.start)
    .map((c) => `${stamp(c.start)} --> ${stamp(c.end)}\n${c.text.replace(/-->/g, "→")}\n`)
    .join("\n")}`;

const base64 = (bytes) => {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return window.btoa(binary);
};

export const MAX_VIDEO_BYTES = 250 * 1024 * 1024;
export const MAX_VIDEO_SECONDS = 900;

/**
 * The sound of a video file as pieces { audio (base64 WAV), offset, seconds }.
 * Throws an Error with code "too_big", "too_long" or "unreadable".
 */
export const soundPieces = async (url) => {
  const fail = (code) => Object.assign(new Error(code), { code });
  const response = await window.fetch(url, { credentials: "same-origin" }).catch(() => null);
  if (!response?.ok) throw fail("unreadable");
  if (Number(response.headers.get("content-length")) > MAX_VIDEO_BYTES) throw fail("too_big");
  const data = await response.arrayBuffer();
  let samples;
  try {
    // An offline context decodes and resamples to its own rate.
    const context = new window.OfflineAudioContext(1, 1, RATE);
    const sound = await context.decodeAudioData(data);
    if (sound.duration > MAX_VIDEO_SECONDS) throw fail("too_long");
    samples = sound.getChannelData(0);
    if (sound.numberOfChannels > 1) {
      const other = sound.getChannelData(1);
      samples = samples.map((v, i) => (v + other[i]) / 2);
    }
  } catch (e) {
    throw e.code === "too_long" ? e : fail("unreadable");
  }
  const cuts = cutPoints(samples);
  return cuts.slice(1).map((end, i) => ({
    audio: base64(encodeWav(samples.subarray(cuts[i], end))),
    offset: cuts[i] / RATE,
    seconds: (end - cuts[i]) / RATE,
  }));
};
