import { ICONS } from "@tracecards/ui";
import { addIcon, getIcon, removeIcon, setIcon } from "obsidian";

// The Tracecards mark, on the ribbon, the panels' tabs and the Tracecards tab: a card with one
// behind it, of which only the top and right edges show, drawn on Lucide's 24 grid, stroked 2
// like Obsidian's own icons, and scaled to the 100 box they use.
const MARK = `<g transform="scale(4.1667)" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
<path d="M9 6.5V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-1.5"/>
<rect x="4" y="8" width="11" height="14" rx="2"/>
</g>`;

// Lucide's icons are drawn on a 24 grid, stroked 2; this scales them to the 100 box.
const ON_LUCIDE_GRID = `transform="scale(4.1667)" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"`;

/** The Lucide icon of a deck that hasn't chosen one, unless the settings choose another. */
const DEFAULT_DECK_ICON = "layers";

/** Adds the Tracecards mark to Obsidian's icons, under its name in `ICONS`. */
export function registerIcon(): void {
  addIcon(ICONS.tracecards, MARK);
}

// Marks where the screens drew the default deck icon, to draw it again when it changes.
const DEFAULT_DECK_ICON_CLASS = "tracecards-default-deck-icon";

/** Draws the icon in the element, as the screens do, and marks it if it's the default deck icon. */
export function drawIcon(element: HTMLElement, icon: string): void {
  setIcon(element, icon);
  element.toggleClass(DEFAULT_DECK_ICON_CLASS, icon === ICONS.deck);
}

/**
 * Adds the icon of decks that haven't chosen one, under `ICONS.deck`: the Lucide icon named, or
 * Lucide's layers for "" or a name Obsidian doesn't have. Draws it again where the screens in
 * `docs` show it; menus and search draw it anew each time they open.
 */
export function setDefaultDeckIcon(lucide: string, docs: Iterable<Document> = []): void {
  const chosen = (lucide && getIcon(lucide)) || getIcon(DEFAULT_DECK_ICON);
  removeIcon(ICONS.deck);
  addIcon(ICONS.deck, `<g ${ON_LUCIDE_GRID}>${chosen?.innerHTML ?? ""}</g>`);
  for (const doc of docs) {
    for (const element of Array.from(
      doc.querySelectorAll<HTMLElement>(`.${DEFAULT_DECK_ICON_CLASS}`),
    ))
      setIcon(element, ICONS.deck);
  }
}
