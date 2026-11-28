import { ICONS } from "@tracecards/ui";
import { addIcon } from "obsidian";

// The Tracecards mark, on the ribbon, the panels' tabs and the Tracecards tab: a card with one
// behind it, of which only the top and right edges show, drawn on Lucide's 24 grid, stroked 2
// like Obsidian's own icons, and scaled to the 100 box they use.
const MARK = `<g transform="scale(4.1667)" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
<path d="M9 6.5V5a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-1.5"/>
<rect x="4" y="8" width="11" height="14" rx="2"/>
</g>`;

// The icon of a deck that hasn't chosen one: two cards leaning apart, a set of cards rather than
// the mark's stack. Thinner than Obsidian's icons, so the pair stays light beside a deck's name.
// The back card's outline stops short of the front card, so the icon needs no fill and works on
// any background. Drawn on Lucide's 24 grid and scaled to the 100 box.
const DECK = `<g transform="scale(4.1667)" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
<path d="M13.1 4H5.5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h2.2" transform="rotate(-10 9 19)"/>
<rect x="9.5" y="4" width="11" height="15" rx="2" transform="rotate(10 15 19)"/>
</g>`;

/** Adds the Tracecards mark and the deck icon to Obsidian's icons, under their names in `ICONS`. */
export function registerIcon(): void {
  addIcon(ICONS.tracecards, MARK);
  addIcon(ICONS.deck, DECK);
}
