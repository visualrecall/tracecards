// Tracecards' screens in a web page rather than Obsidian (`@tracecards/ui/web`, with its styles in
// `@tracecards/ui/web.css`): a Host over a file store, and what Obsidian draws for the plugin.
// An app supplies only the file store and the page's colours.
export {
  type CardResult,
  type DeckResult,
  fuzzyMatch,
  recentResults,
  searchCards,
  searchDecks,
} from "./cardSearch";
export type { FileStore, VaultFile } from "./files";
export { type Overlay, type Toast, WebHost, type WebHostOptions } from "./host";
export { CardView, Modal, Overlays } from "./Overlays";
export { RecentCards } from "./recent";
export { Highlighted, Search, SmallCover } from "./Search";
export { FileVault, newId } from "./vault";
