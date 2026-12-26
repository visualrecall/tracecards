import { CARD_SIZE } from "@tracecards/ui";
import { type App, Notice, type TFile, View } from "obsidian";
import { type CanvasPoint, nodeShowing } from "./canvasInternals";

// The Excalidraw plugin shows an embedded note with a node of an Obsidian canvas it keeps out of
// sight, so a card in a drawing shows its face as it does on a canvas. The frame around it is
// Excalidraw's own, and changed through the API it offers scripts and plugins. What's used of both
// is typed here by hand and checked before use: without it, the card stays in Excalidraw's frame.

/** The width and height Excalidraw gives a new embedded note. */
const NEW_FRAME_SIZE = 500;

/** The radius of a card's corners, as a share of its width: 9.5 on a card 225 wide. */
const CORNER = 9.5 / 225;

/** The parts of an embedded note's frame that Tracecards uses. */
interface Frame {
  id: string;
  x: number;
  width: number;
  height: number;
  /** Rounded corners: type 3 has a radius of its own, `value`, in the drawing's units. */
  roundness: { type: number; value?: number } | null;
  /** The arrows and text attached to it. */
  boundElements?: readonly unknown[] | null;
}

/** The parts of Excalidraw's API, ExcalidrawAutomate, that Tracecards uses. */
interface ExcalidrawApi {
  /** Sets how new elements look. */
  setStyle(style: { strokeColor: string; backgroundColor: string }): void;
  /** The editor, which knows the stroke colour chosen for new elements. */
  getExcalidrawAPI(): { getAppState(): { currentItemStrokeColor: string } };
  /** The middle of what the drawing shows, in its own units. */
  getViewCenterPosition(): CanvasPoint;
  /** Makes an element showing the file, which `addElementsToView` adds, and returns its id. */
  addEmbeddable(
    x: number,
    y: number,
    width: number,
    height: number,
    url: undefined,
    file: TFile,
  ): string | null;
  selectElementsInView(ids: string[]): void;
  getViewElements(): readonly Frame[];
  /** Makes copies to change, which `addElementsToView` puts in place of the originals. */
  copyViewElementsToEAforEditing(elements: readonly Frame[]): void;
  getElement(id: string): Frame | undefined;
  addElementsToView(
    repositionToCursor: boolean,
    save: boolean,
    newElementsOnTop: boolean,
    shouldRestoreElements: boolean,
    captureUpdate: "IMMEDIATELY" | "NEVER",
  ): Promise<unknown>;
  destroy?(): void;
}

const API_METHODS = [
  "setStyle",
  "getExcalidrawAPI",
  "getViewCenterPosition",
  "addEmbeddable",
  "selectElementsInView",
  "getViewElements",
  "copyViewElementsToEAforEditing",
  "getElement",
  "addElementsToView",
] as const;

/** Excalidraw's API for the drawing in this view, or null when it lacks what Tracecards uses. */
function apiFor(view: View): ExcalidrawApi | null {
  const { ExcalidrawAutomate } = window as Window & {
    ExcalidrawAutomate?: { getAPI?: (view: View) => Record<string, unknown> };
  };
  const api = ExcalidrawAutomate?.getAPI?.(view);
  return api && API_METHODS.every((name) => typeof api[name] === "function")
    ? (api as unknown as ExcalidrawApi)
    : null;
}

/** Gives a square frame the shape of a card, round corners too, in the middle of where it was. */
function shapeAsCard(frame: Frame): void {
  const width = (frame.height * CARD_SIZE.width) / CARD_SIZE.height;
  frame.x += (frame.width - width) / 2;
  frame.width = width;
  frame.roundness = { type: 3, value: width * CORNER };
}

/** Inserts a card in the Excalidraw drawing in the active tab, or null when there's none. */
export function drawingInserter(app: App): ((file: TFile) => void) | null {
  const view = app.workspace.getActiveViewOfType(View);
  if (view?.getViewType() !== "excalidraw") return null;
  return (file) => void insertInMiddle(view, file);
}

/** Puts a card in the middle of what the drawing shows, selected, as Excalidraw does a file. */
async function insertInMiddle(drawing: View, file: TFile): Promise<void> {
  const api = apiFor(drawing);
  if (!api) {
    new Notice("Excalidraw needs an update before cards can be inserted.");
    return;
  }
  try {
    const { x, y } = api.getViewCenterPosition();
    const { currentItemStrokeColor } = api.getExcalidrawAPI().getAppState();
    api.setStyle({ strokeColor: currentItemStrokeColor, backgroundColor: "transparent" });
    const size = NEW_FRAME_SIZE;
    const id = api.addEmbeddable(x - size / 2, y - size / 2, size, size, undefined, file);
    const frame = id === null ? undefined : api.getElement(id);
    if (!frame) return;
    shapeAsCard(frame);
    await api.addElementsToView(false, true, true, false, "IMMEDIATELY");
    api.selectElementsInView([frame.id]);
  } finally {
    api.destroy?.();
  }
}

/**
 * Fits the frame of the card shown in `contentEl`, if it's in an Excalidraw drawing, to the card,
 * without the empty space on its sides. Only a frame as Excalidraw makes it is changed, so one the
 * user has resized, or attached an arrow to, is left alone.
 */
export function fitExcalidrawFrame(app: App, contentEl: HTMLElement): void {
  // Excalidraw notes which frame a node belongs to only after making it, which loads the card.
  queueMicrotask(() => {
    for (const { view } of app.workspace.getLeavesOfType("excalidraw")) {
      const { canvasNodeFactory } = view as View & { canvasNodeFactory?: { nodes?: unknown } };
      const found = nodeShowing(canvasNodeFactory?.nodes, contentEl);
      if (!found) continue;
      const api = apiFor(view);
      if (api) void fit(api, found.id).finally(() => api.destroy?.());
      return;
    }
  });
}

async function fit(api: ExcalidrawApi, id: string): Promise<void> {
  const frame = api.getViewElements().find((element) => element.id === id);
  if (frame?.width !== NEW_FRAME_SIZE || frame.height !== NEW_FRAME_SIZE) return;
  if (frame.boundElements?.length) return;
  api.copyViewElementsToEAforEditing([frame]);
  const fitted = api.getElement(id);
  if (!fitted) return;
  shapeAsCard(fitted);
  // Not a step of its own in the drawing's undo history: undoing goes back to before the card.
  await api.addElementsToView(false, false, false, false, "NEVER");
}
