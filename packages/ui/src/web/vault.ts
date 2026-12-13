// The vault the screens show, built from a file store's files with Tracecards' own code.
import {
  buildVault,
  type Card,
  parseFrontmatter,
  splitFrontmatter,
  ulid,
  type VaultEntry,
} from "@tracecards/core";
import type { Store, VaultSnapshot } from "../store";
import type { FileStore, VaultFile } from "./files";

const IMAGE = /\.(avif|bmp|gif|jpe?g|png|svg|webp)$/i;

/** A new card's id. */
export function newId(): string {
  return ulid(Date.now(), (count) => crypto.getRandomValues(new Uint8Array(count)));
}

/** Implements the screens' `Store` over a file store's files, and keeps cover images' URLs. */
export class FileVault implements Store<VaultSnapshot> {
  private snapshot: VaultSnapshot = { folder: "", vault: null };
  private readonly listeners = new Set<() => void>();
  /** Every file by path, as last read. */
  byPath = new Map<string, VaultFile>();
  /** Image files by name, for wikilinks that give just a name, as Obsidian finds them. */
  private byName = new Map<string, VaultFile>();
  private urls = new Map<VaultFile, string>();
  loaded = false;
  private stop: (() => void) | null = null;

  constructor(readonly files: FileStore) {}

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getSnapshot = (): VaultSnapshot => this.snapshot;

  get decks() {
    return this.snapshot.vault?.decks ?? [];
  }

  /** Starts following the files. Resolves once they've been read the first time, or rejects if they can't be. */
  start(): Promise<void> {
    return new Promise((resolve, reject) => {
      this.stop = this.files.watch(
        (all) => {
          this.update(all);
          if (!this.loaded) {
            this.loaded = true;
            resolve();
          }
        },
        (error) => {
          if (!this.loaded) reject(error instanceof Error ? error : new Error(String(error)));
        },
      );
    });
  }

  /** Stops following the files and releases the cover images' URLs. */
  dispose(): void {
    this.stop?.();
    this.stop = null;
    for (const url of this.urls.values()) URL.revokeObjectURL(url);
    this.urls.clear();
  }

  private update(all: VaultFile[]): void {
    const entries: VaultEntry[] = [];
    const byPath = new Map<string, VaultFile>();
    const byName = new Map<string, VaultFile>();
    for (const file of all) {
      byPath.set(file.path, file);
      if (file.folder) {
        entries.push({ type: "folder", path: file.path });
        continue;
      }
      const name = file.path.slice(file.path.lastIndexOf("/") + 1);
      if (IMAGE.test(name) && !byName.has(name)) byName.set(name, file);
      const frontmatter = file.path.endsWith(".md")
        ? readFrontmatter(file.text ?? "")
        : ({ ok: true, data: {} } as const);
      entries.push({ type: "file", path: file.path, frontmatter });
    }
    // Blob URLs for images that went away are released; the ones still shown are kept.
    const urls = new Map<VaultFile, string>();
    for (const [file, url] of this.urls) {
      const same = byPath.get(file.path);
      if (same && same.blob === file.blob) urls.set(same, url);
      else URL.revokeObjectURL(url);
    }
    this.byPath = byPath;
    this.byName = byName;
    this.urls = urls;
    this.snapshot = { folder: "", vault: buildVault(entries) };
    for (const listener of this.listeners) listener();
  }

  /** The image a cover wikilink leads to: a path in the vault, or a name found anywhere in it. */
  coverFile(card: Card): VaultFile | null {
    if (!card.cover) return null;
    const file =
      this.byPath.get(card.cover) ??
      this.byName.get(card.cover.slice(card.cover.lastIndexOf("/") + 1));
    return file?.blob && IMAGE.test(file.path) ? file : null;
  }

  coverUrl(card: Card): string | null {
    const file = this.coverFile(card);
    if (!file?.blob) return null;
    let url = this.urls.get(file);
    if (!url) {
      url = URL.createObjectURL(file.blob);
      this.urls.set(file, url);
    }
    return url;
  }

  /** The card's note: its file's text after the frontmatter. */
  body(card: Card): string {
    return splitFrontmatter(this.byPath.get(card.path)?.text ?? "").body;
  }
}

function readFrontmatter(text: string) {
  const { frontmatter } = splitFrontmatter(text);
  return frontmatter === null ? ({ ok: true, data: {} } as const) : parseFrontmatter(frontmatter);
}
