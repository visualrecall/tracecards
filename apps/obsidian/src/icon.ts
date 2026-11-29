import { ICONS } from "@tracecards/ui";
import { addIcon } from "obsidian";

// The Tracecards mark, on the ribbon, the panels' tabs and the Tracecards tab: a card with one
// behind it, of which only the top and right edges show, drawn on Lucide's 24 grid, stroked 2
// like Obsidian's own icons, and scaled to the 100 box they use.
const MARK = `<g transform="scale(4.1667)" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
<path d="M9 6.5V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-1.5"/>
<rect x="4" y="8" width="11" height="14" rx="2"/>
</g>`;

/** Adds the Tracecards mark to Obsidian's icons, under its name in `ICONS`. */
export function registerIcon(): void {
  addIcon(ICONS.tracecards, MARK);
}
