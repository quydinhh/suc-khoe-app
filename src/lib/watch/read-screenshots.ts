import { combineReadings, readScreen, splitColumns, type ScreenReading, type TextBox, type WatchReading } from "./parse";

/** Two sizes of the same picture: digits misread at one are usually clean at the other. */
const WIDTHS = [645, 1032];

export type ReadProgress = { stage: "loading" } | { stage: "reading"; index: number; total: number };

async function toCanvas(file: File, width: number): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = Math.round((bitmap.height * width) / bitmap.width);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is not available.");
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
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
): Promise<WatchReading> {
  onProgress({ stage: "loading" });
  const { createWorker, OEM, PSM } = await import("tesseract.js");
  const worker = await createWorker("vie", OEM.LSTM_ONLY, {
    workerPath: "/ocr/worker.min.js",
    corePath: "/ocr",
    langPath: "/ocr",
    workerBlobURL: false,
  });

  try {
    // Labels and numbers are scattered over tiles, not set as paragraphs.
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });

    const screens: ScreenReading[][] = [];
    for (const [index, file] of files.entries()) {
      onProgress({ stage: "reading", index, total: files.length });
      const passes: ScreenReading[] = [];
      for (const width of WIDTHS) {
        const { data } = await worker.recognize(await toCanvas(file, width), {}, { blocks: true, text: false });
        const lines = (data.blocks ?? []).flatMap((block) => block.paragraphs.flatMap((paragraph) => paragraph.lines));
        const boxes = lines.flatMap((line) =>
          splitColumns(
            line.words.map(
              ({ text, bbox }): TextBox => ({
                text,
                x0: bbox.x0 / width,
                y0: bbox.y0 / width,
                x1: bbox.x1 / width,
                y1: bbox.y1 / width,
              }),
            ),
          ),
        );
        passes.push(readScreen(boxes));
      }
      screens.push(passes);
    }
    return combineReadings(screens, maxDay);
  } finally {
    // The engine holds a lot of memory, which matters on a phone.
    await worker.terminate();
  }
}
