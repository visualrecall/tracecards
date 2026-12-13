// The cards opened last, newest first, by path, as the Obsidian plugin keeps them for its search
// (apps/obsidian/src/recent.ts), in the browser's local storage. Paths that no longer exist are
// skipped where they're shown.

/** How many cards are remembered. Search shows the first few that still exist. */
const KEPT = 10;

export class RecentCards {
  private paths: readonly string[];

  /** `key` is the local storage key the list is kept under. */
  constructor(private readonly key: string) {
    let saved: unknown = [];
    try {
      saved = JSON.parse(localStorage.getItem(key) ?? "[]");
    } catch {
      // Unreadable or not allowed: start a new list.
    }
    this.paths = Array.isArray(saved)
      ? saved.filter((path): path is string => typeof path === "string").slice(0, KEPT)
      : [];
  }

  get list(): readonly string[] {
    return this.paths;
  }

  add(path: string): void {
    this.paths = [path, ...this.paths.filter((other) => other !== path)].slice(0, KEPT);
    try {
      localStorage.setItem(this.key, JSON.stringify(this.paths));
    } catch {
      // Remembering is a convenience: the list lasts until the page closes.
    }
  }
}
