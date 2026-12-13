// Tracecards' screens in a web page rather than Obsidian (`@tracecards/ui/web`): a Host over a
// file store, and what Obsidian draws for the plugin. An app supplies only the file store.
export type { FileStore, VaultFile } from "./files";
export { type Overlay, type Toast, WebHost, type WebHostOptions } from "./host";
export { RecentCards } from "./recent";
export { FileVault, newId } from "./vault";
