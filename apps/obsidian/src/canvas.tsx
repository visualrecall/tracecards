import { findCard } from "@tracecards/core";
import { CARD_SIZE, CardFace, ICONS, useHost } from "@tracecards/ui";
import { type App, Component, setIcon, setTooltip, type TFile, View } from "obsidian";
import { useRef, useSyncExternalStore } from "react";
import { createRoot, type Root } from "react-dom/client";
import { type Canvas, canvasIn, type Embed, lockShape, overrideEmbed } from "./canvasInternals";
import { fitExcalidrawFrame } from "./excalidraw";
import type TracecardsPlugin from "./main";
import type { VaultStore } from "./store";
import { screen } from "./screen";

/** On the Tracecards button in each canvas's toolbar. */
const BUTTON_CLASS = "tracecards-canvas-button";

/** How long a finger stays down, in milliseconds, before it's a long press, which opens a menu. */
const LONG_PRESS = 400;

/** How far a finger moves, in pixels, before it's a drag rather than a tap. */
const SLOP = 10;

/** How long after a tap opens a card another is taken for the rest of a double tap, in ms. */
const DOUBLE_TAP = 500;

/**
 * Brings Tracecards into Obsidian's Canvas. Each canvas's toolbar gets a button that adds a card,
 * chosen in card search, where the button is clicked or dropped. Cards on a canvas, which are
 * ordinary file nodes, show their face rather than their note, and double-clicking one, or tapping
 * it once it's selected, opens it.
 * Both rely on Canvas internals, since Obsidian has no plugin API for Canvas.
 */
export function registerCanvas(plugin: TracecardsPlugin): void {
  const { workspace } = plugin.app;
  const addButtons = () => {
    for (const leaf of workspace.getLeavesOfType("canvas")) {
      const canvas = canvasIn(leaf.view);
      if (canvas) addButton(plugin, canvas);
    }
  };
  workspace.onLayoutReady(addButtons);
  plugin.registerEvent(workspace.on("layout-change", addButtons));
  plugin.registerEvent(workspace.on("active-leaf-change", addButtons));
  plugin.register(() => {
    for (const leaf of workspace.getLeavesOfType("canvas")) {
      canvasIn(leaf.view)?.cardMenuEl.querySelector(`.${BUTTON_CLASS}`)?.remove();
    }
  });

  overrideEmbed(plugin, "md", ({ containerEl }, file) =>
    containerEl.hasClass("canvas-node-content") && plugin.store.isCard(file.path)
      ? new CanvasCardEmbed(plugin, containerEl, file)
      : null,
  );
}

/**
 * Adds the Tracecards button to the canvas's toolbar, after Obsidian's own, working as they do:
 * click it to add a card in the middle, or drag it to where the card should go.
 */
function addButton(plugin: TracecardsPlugin, canvas: Canvas): void {
  const menu = canvas.cardMenuEl;
  if (menu.querySelector(`.${BUTTON_CLASS}`)) return;
  const button = menu.createDiv({
    cls: ["canvas-card-menu-button", "mod-draggable", BUTTON_CLASS],
  });
  setIcon(button, ICONS.tracecards);
  setTooltip(button, "Drag to add card from Tracecards", { placement: "top" });
  button.addEventListener("click", () => plugin.pickCard((file) => insertInMiddle(canvas, file)));
  button.addEventListener("pointerdown", (event) =>
    canvas.dragTempNode(event, CARD_SIZE, (pos) => {
      canvas.deselectAll();
      plugin.pickCard((file) => canvas.createFileNode({ pos, size: CARD_SIZE, file }));
    }),
  );
}

function insertInMiddle(canvas: Canvas, file: TFile): void {
  canvas.createFileNode({ pos: canvas.posCenter(), size: CARD_SIZE, position: "center", file });
}

/** Inserts a card in the canvas in the active tab, or null when there's none that can be edited. */
export function canvasInserter(app: App): ((file: TFile) => void) | null {
  const view = app.workspace.getActiveViewOfType(View);
  const canvas = view?.getViewType() === "canvas" ? canvasIn(view) : null;
  if (!canvas || canvas.readonly) return null;
  return (file) => insertInMiddle(canvas, file);
}

/** Shows a card in a canvas node: its face, where Obsidian would show its note. */
class CanvasCardEmbed extends Component implements Embed {
  private root: Root | null = null;

  constructor(
    private readonly plugin: TracecardsPlugin,
    private readonly containerEl: HTMLElement,
    private readonly file: TFile,
  ) {
    super();
  }

  loadFile(): void {
    if (this.root) return;
    const { host, store } = this.plugin;
    // Nodes made elsewhere, such as by Obsidian's "Add note from vault", are square at first.
    lockShape(this.plugin.app, this.containerEl, CARD_SIZE);
    // In a drawing, the Excalidraw plugin's frame around the node is square too.
    fitExcalidrawFrame(this.plugin.app, this.containerEl);
    this.root = createRoot(this.containerEl.createDiv("tracecards-canvas-card"));
    this.root.render(screen(host, <CanvasCard store={store} file={this.file} />));
  }

  override onunload(): void {
    this.root?.unmount();
    this.root = null;
  }
}

/** Drops a tap that comes right after the one that opened a card, so it doesn't edit the card. */
function ignoreSecondTap(doc: Document): void {
  const ignore = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  const events = ["pointerdown", "mousedown", "click"];
  for (const name of events) doc.addEventListener(name, ignore, true);
  window.setTimeout(() => {
    for (const name of events) doc.removeEventListener(name, ignore, true);
  }, DOUBLE_TAP);
}

/** The card's face, kept up to date, or its file's name while it isn't found among the cards. */
function CanvasCard({ store, file }: { store: VaultStore; file: TFile }) {
  const host = useHost();
  const { vault } = useSyncExternalStore(store.subscribe, store.getSnapshot);
  const touch = useRef<{ x: number; y: number; at: number } | null>(null);
  // Read on each change, since renaming a file keeps the same `TFile`.
  const path = store.relativePath(file.path);
  const card = vault && path !== null ? findCard(vault.decks, path) : undefined;
  if (!card) return <p className="tracecards-canvas-card-missing">{file.basename}</p>;
  return (
    // A tap opens the card too, since two aren't a double click everywhere, and Excalidraw cancels
    // the click of a quick second one. The first tap, which selects the card, doesn't reach it:
    // Canvas and Excalidraw cover it until then.
    <div
      onDoubleClick={(event) => host.openCard(card, event.nativeEvent)}
      onTouchStart={({ touches, timeStamp }) => {
        const finger = touches[0];
        touch.current =
          finger && touches.length === 1
            ? { x: finger.clientX, y: finger.clientY, at: timeStamp }
            : null;
      }}
      onTouchEnd={(event) => {
        const start = touch.current;
        const finger = event.changedTouches[0];
        touch.current = null;
        if (!start || !finger || event.timeStamp - start.at > LONG_PRESS) return;
        if (Math.hypot(finger.clientX - start.x, finger.clientY - start.y) > SLOP) return;
        event.preventDefault();
        ignoreSecondTap(event.currentTarget.ownerDocument);
        host.openCard(card);
      }}
    >
      <CardFace card={card} />
    </div>
  );
}
