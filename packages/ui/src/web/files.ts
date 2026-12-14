/**
 * Where a web page keeps a Tracecards folder: the one thing an app outside Obsidian supplies for
 * the web host. Paths are inside the folder, with `/`, as in the vault format: a deck is a folder,
 * a card is `<deck>/<title>.md`, and pictures are in `attachments/`.
 */
export interface VaultFile {
  /** Path in the folder with `/`, such as `Ideas/Hire, don't buy.md` or `attachments/x.jpg`. */
  path: string;
  folder: boolean;
  /** A markdown file's text. */
  text?: string | undefined;
  /** Any other file's contents, such as a cover image. */
  blob?: Blob | undefined;
}

/**
 * A store that keeps files elsewhere, such as on a server, may refuse a write because the file was
 * changed there since it was read. It then rejects with an error whose `changedElsewhere` is true,
 * and sends the latest files to its watchers, so the screens can show them instead of an error.
 */
export interface FileStore {
  /**
   * Calls `listener` with every file now and whenever any changes, and `failed` if the files can't
   * be read. Returns a function that stops listening.
   */
  watch(listener: (all: VaultFile[]) => void, failed?: (error: unknown) => void): () => void;
  get(path: string): Promise<VaultFile | undefined>;
  exists(path: string): Promise<boolean>;
  addFolder(path: string): Promise<unknown>;
  writeText(path: string, text: string): Promise<unknown>;
  writeBlob(path: string, blob: Blob): Promise<unknown>;
  /** Moves a file, or a folder with everything in it. */
  move(from: string, to: string): Promise<void>;
  /** Deletes a file or a folder with everything in it, where it can still be recovered. */
  trash(path: string): Promise<void>;
}
