/**
 * The colors of a picture, read once as a small grid. Rules stay synchronous:
 * this starts the loading and answers "not known yet" (undefined); when the
 * picture has been read the sidebar checks again. "unknown": it could not be
 * read (e.g. another site's image).
 */
import { requestRecheck } from "./recheck";

const SIZE = 32;
const results = new Map();

export const imageSamples = (url) => {
  if (results.has(url)) return results.get(url);
  results.set(url, undefined);
  const finish = (value) => {
    results.set(url, value);
    requestRecheck();
  };
  const img = new window.Image();
  img.crossOrigin = "anonymous";
  img.onload = () => {
    try {
      const canvas = document.createElement("canvas");
      canvas.width = SIZE;
      canvas.height = SIZE;
      const context = canvas.getContext("2d");
      context.drawImage(img, 0, 0, SIZE, SIZE);
      const { data } = context.getImageData(0, 0, SIZE, SIZE);
      const points = [];
      for (let i = 0; i < data.length; i += 4) points.push([data[i], data[i + 1], data[i + 2]]);
      finish(points);
    } catch (e) {
      finish("unknown");
    }
  };
  img.onerror = () => finish("unknown");
  img.src = url;
  return undefined;
};
