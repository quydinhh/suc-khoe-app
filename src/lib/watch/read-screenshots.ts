import { combineActivity, readActivity, splitTiles, type ActivityPass, type ActivityReading } from "./activity";
import { combineReadings, readScreen, splitColumns, type ScreenReading, type WatchReading } from "./parse";
import type { TextBox } from "./text";

/** Two sizes of the same picture: digits misread at one are usually clean at the other. */
const WIDTHS = [645, 1032];

/**
 * Shared workout pictures are up to ten screens long. Everything the app keeps
 * is in this top part, in image widths; the rest is charts.
 */
const MAX_HEIGHT = 5.2;

/** The date on a workout picture is pale grey, so its card is read once more with the contrast raised. */
const HEADER_HEIGHT = 0.43;

export type ReadProgress = { stage: "loading" } | { stage: "reading"; index: number; total: number };

export type ScreenshotReadings = {
  /** Null when no picture shows morning numbers. */
  checkin: WatchReading | null;
  activities: ActivityReading[];
};

function toCanvas(bitmap: ImageBitmap, width: number, maxHeight: number): HTMLCanvasElement {
  const scale = width / bitmap.width;
  const sourceHeight = Math.min(bitmap.height, Math.round(bitmap.width * maxHeight));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = Math.round(sourceHeight * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is not available.");
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, bitmap.width, sourceHeight, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Makes pale text stand out from its background. A picture shared in dark mode comes out as dark text on white. */
function raiseContrast(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  const { data } = image;
  const lumaAt = (i: number) => 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  const shades = new Uint32Array(256);
  for (let i = 0; i < data.length; i += 4) shades[Math.round(lumaAt(i))]++;
  const background = shades.indexOf(Math.max(...shades));
  const contrast =
    background < 128
      ? (luma: number) => 255 - Math.max(0, luma - background) * 2
      : (luma: number) => (luma >= 235 ? 255 : luma * 0.75);
  for (let i = 0; i < data.length; i += 4) data[i] = data[i + 1] = data[i + 2] = contrast(lumaAt(i));
  context.putImageData(image, 0, 0);
  return canvas;
}

/**
 * Reads Huawei Health screenshots in the browser. The pictures never leave the
 * device: the engine and its Vietnamese model are served by this app and run in
 * a web worker.
 */
export async function readScreenshots(
  files: readonly File[],
  maxDay: string,
  onProgress: (progress: ReadProgress) => void,
): Promise<ScreenshotReadings> {
  onProgress({ stage: "loading" });
  const { createWorker, OEM, PSM } = await import("tesseract.js");
  const worker = await createWorker("vie", OEM.LSTM_ONLY, {
    workerPath: "/ocr/worker.min.js",
    corePath: "/ocr",
    langPath: "/ocr",
    workerBlobURL: false,
  });

  /** Recognised words, grouped by line. */
  async function recognize(canvas: HTMLCanvasElement): Promise<TextBox[][]> {
    const { width } = canvas;
    const { data } = await worker.recognize(canvas, {}, { blocks: true, text: false });
    const lines = (data.blocks ?? []).flatMap((block) => block.paragraphs.flatMap((paragraph) => paragraph.lines));
    return lines.map((line) =>
      line.words.map(({ text, bbox }) => ({
        text,
        x0: bbox.x0 / width,
        y0: bbox.y0 / width,
        x1: bbox.x1 / width,
        y1: bbox.y1 / width,
      })),
    );
  }

  try {
    // Labels and numbers are scattered over tiles, not set as paragraphs.
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });

    const mornings: ScreenReading[][] = [];
    const activities: ActivityReading[] = [];
    for (const [index, file] of files.entries()) {
      onProgress({ stage: "reading", index, total: files.length });
      const bitmap = await createImageBitmap(file);
      try {
        const morning: ScreenReading[] = [];
        const workout: ActivityPass[] = [];
        for (const width of WIDTHS) {
          const lines = await recognize(toCanvas(bitmap, width, MAX_HEIGHT));
          morning.push(readScreen(lines.flatMap(splitColumns)));
          const pass = readActivity(lines.flatMap(splitTiles));
          if (pass) workout.push(pass);
        }
        if (workout.length === 0) {
          mornings.push(morning);
          continue;
        }
        const header = await recognize(raiseContrast(toCanvas(bitmap, WIDTHS[1], HEADER_HEIGHT)));
        const headerPass = readActivity(header.flatMap(splitTiles));
        if (headerPass) workout.push(headerPass);
        const activity = combineActivity(workout, maxDay);
        if (activity) activities.push(activity);
      } finally {
        bitmap.close();
      }
    }
    return { checkin: mornings.length > 0 ? combineReadings(mornings, maxDay) : null, activities };
  } finally {
    // The engine holds a lot of memory, which matters on a phone.
    await worker.terminate();
  }
}
