import { ICONS } from "@tracecards/ui";
import { addIcon } from "obsidian";

// The Tracecards mark, three stacked card outlines, drawn on a 64 grid and scaled to the
// 100 box Obsidian's icons use. The back two cards are open paths that stop where the card
// in front of them starts, so the icon needs no fill and works on any background. Unlike
// the logo, the cards sit further apart and aren't faded, so they stay apart at 16px.
const MARK = `<g transform="scale(1.5625)" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="butt" stroke-linejoin="round">
<path d="M27 12.75V11a4 4 0 0 1 4-4H49a4 4 0 0 1 4 4V37a4 4 0 0 1-4 4H47.25"/>
<path d="M19 20.75V19a4 4 0 0 1 4-4H41a4 4 0 0 1 4 4V45a4 4 0 0 1-4 4H39.25"/>
<rect x="11" y="23" width="26" height="34" rx="4"/>
</g>`;

// The icon of a deck that hasn't chosen one: a wide card with the rounded top of one behind it,
// drawn on Lucide's 24 grid, stroked 2, and scaled to the 100 box.
const DECK = `<g transform="scale(4.1667)" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
<rect x="2" y="9" width="20" height="13" rx="2"/>
<path d="M4 5.5V5a1.5 1.5 0 0 1 1.5-1.5h13A1.5 1.5 0 0 1 20 5v.5"/>
</g>`;

/** Adds the Tracecards mark and the deck icon to Obsidian's icons, under their names in `ICONS`. */
export function registerIcon(): void {
  addIcon(ICONS.tracecards, MARK);
  addIcon(ICONS.deck, DECK);
}
