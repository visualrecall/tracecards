import { parseFrontmatter, splitFrontmatter } from "@tracecards/core";
import { beforeEach, describe, expect, it } from "vitest";
import type { FileStore, VaultFile } from "../src/web/files";
import { bookmarkMenu } from "../src/bookmarkActions";
import { WebHost } from "../src/web/host";
import { FileVault } from "../src/web/vault";

/** A file store in memory that tells its watchers about every change, as a database would. */
class MemoryFiles implements FileStore {
  readonly files = new Map<string, VaultFile>();
  private readonly listeners = new Set<(all: VaultFile[]) => void>();

  constructor(initial: VaultFile[] = []) {
    for (const file of initial) this.files.set(file.path, file);
  }

  private changed() {
    for (const listener of this.listeners) listener([...this.files.values()]);
  }

  watch(listener: (all: VaultFile[]) => void) {
    this.listeners.add(listener);
    listener([...this.files.values()]);
    return () => this.listeners.delete(listener);
  }

  get = async (path: string) => this.files.get(path);
  exists = async (path: string) => this.files.has(path);

  async addFolder(path: string) {
    this.files.set(path, { path, folder: true });
    this.changed();
  }

  async writeText(path: string, text: string) {
    this.files.set(path, { path, folder: false, text });
    this.changed();
  }

  async writeBlob(path: string, blob: Blob) {
    this.files.set(path, { path, folder: false, blob });
    this.changed();
  }

  async move(from: string, to: string) {
    for (const [path, file] of [...this.files]) {
      if (path !== from && !path.startsWith(`${from}/`)) continue;
      this.files.delete(path);
      const moved = to + path.slice(from.length);
      this.files.set(moved, { ...file, path: moved });
    }
    this.changed();
  }

  async trash(path: string) {
    for (const key of [...this.files.keys()])
      if (key === path || key.startsWith(`${path}/`)) this.files.delete(key);
    this.changed();
  }
}

const fields = (text: string | undefined) => {
  const { frontmatter } = splitFrontmatter(text ?? "");
  const parsed = parseFrontmatter(frontmatter ?? "");
  return parsed.ok ? parsed.data : {};
};

describe("WebHost", () => {
  let files: MemoryFiles;
  let vault: FileVault;
  let host: WebHost;

  beforeEach(async () => {
    files = new MemoryFiles([
      { path: "Ideas", folder: true },
      {
        path: "Ideas/Anchoring.md",
        folder: false,
        text: "---\nid: 01J0000000000000000000000A\nrank: 1\n---\nThe note\n",
      },
      { path: "Later", folder: true },
    ]);
    vault = new FileVault(files);
    await vault.start();
    host = new WebHost(vault);
  });

  it("offers only to copy a bookmark's link to someone who may only look", () => {
    const card = vault.decks[0]!.cards[0]!;
    const bookmark = { url: "https://example.com", primary: false };
    const titles = (one: WebHost) =>
      bookmarkMenu(one, card, bookmark).map((entry) =>
        typeof entry === "object" && "title" in entry ? entry.title : "-",
      );
    expect(titles(new WebHost(vault, { readOnly: true }))).toEqual(["Copy link"]);
    expect(titles(host)).toContain("Delete");
  });

  it("builds the vault from the store's files", () => {
    expect(vault.decks.map((deck) => [deck.name, deck.cards.map((card) => card.title)])).toEqual([
      ["Ideas", ["Anchoring"]],
      ["Later", []],
    ]);
  });

  it("creates a card file with an id, its description and when it was made", async () => {
    const deck = vault.decks.find((one) => one.name === "Later")!;
    const path = await host.createCard({ deck, title: "Sunk cost", description: "We keep going." });
    expect(path).toBe("Later/Sunk cost.md");
    const saved = fields(files.files.get("Later/Sunk cost.md")?.text);
    expect(saved.description).toBe("We keep going.");
    expect(typeof saved.id).toBe("string");
    expect(typeof saved.created).toBe("string");
  });

  it("refuses a second card with the same title in a deck", async () => {
    const deck = vault.decks.find((one) => one.name === "Ideas")!;
    expect(await host.createCard({ deck, title: "Anchoring" })).toBeNull();
  });

  it("moves a card to another deck with its new rank, keeping the note", async () => {
    const card = vault.decks[0]!.cards[0]!;
    const later = vault.decks.find((one) => one.name === "Later")!;
    expect(await host.moveCard(card, later, 5)).toBe(true);
    const text = files.files.get("Later/Anchoring.md")?.text;
    expect(fields(text).rank).toBe(5);
    expect(splitFrontmatter(text ?? "").body).toBe("The note\n");
    expect(files.files.has("Ideas/Anchoring.md")).toBe(false);
  });

  it("writes a deck's fields to its _deck.md, creating it when there's none", async () => {
    const deck = vault.decks.find((one) => one.name === "Later")!;
    expect(await host.updateDecks([{ deck, icon: "brain", pad: 2 }])).toBe(true);
    expect(fields(files.files.get("Later/_deck.md")?.text)).toEqual({ icon: "brain", pad: 2 });
  });

  it("keeps the frontmatter when the note is rewritten", async () => {
    const card = vault.decks[0]!.cards[0]!;
    await host.writeBody(card, "New note\n");
    const text = files.files.get("Ideas/Anchoring.md")?.text ?? "";
    expect(fields(text).rank).toBe(1);
    expect(splitFrontmatter(text).body).toBe("New note\n");
  });

  it("says why a change failed and resolves to false", async () => {
    const card = vault.decks[0]!.cards[0]!;
    files.files.delete("Ideas/Anchoring.md");
    expect(await host.updateCards([{ card, rank: 3 }])).toBe(false);
    expect(host.toasts.getSnapshot().at(-1)?.message).toMatch(/^Couldn't move the card: /);
  });
});
