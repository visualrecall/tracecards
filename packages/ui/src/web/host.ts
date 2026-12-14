// The screens' `Host` in a web page, as the Obsidian plugin implements it with Obsidian's API
// (apps/obsidian/src/host.ts and actions.ts). Changes go to the vault's file store; menus, dialogs
// and the open card go on a list that `Overlays` draws.
import {
  addBookmark,
  ATTACHMENTS,
  type BookmarkFields,
  type Card,
  coverFileName,
  DECK_FILE,
  type Deck,
  editBookmark,
  ensureId,
  type Frontmatter,
  newCardFile,
  newFile,
  parseFrontmatter,
  removeBookmark,
  setCover,
  setCoverCrop,
  setDescription,
  setPad,
  setPrimaryBookmark,
  setRank,
  splitFrontmatter,
} from "@tracecards/core";
import { createElement, icons } from "lucide";
import type { CoverImage } from "../coverImage";
import { DEFAULT_GENERATE_SETTINGS } from "../generate";
import type {
  CardEdit,
  CardFormRequest,
  CardUpdate,
  Confirmation,
  DeckUpdate,
  FieldsPrompt,
  Host,
  HttpRequest,
  HttpResponse,
  MenuEntry,
  NewCard,
  Printing,
  Sheet,
} from "../host";
import { ValueStore } from "../store";
import { DEFAULT_TITLE_CASE } from "../titleCase";
import type { RecentCards } from "./recent";
import { type FileVault, newId } from "./vault";

/** What's showing over the screen: dialogs, menus and the open card, the last one on top. */
export type Overlay =
  | { kind: "menu"; entries: MenuEntry[]; x: number; y: number }
  | { kind: "fields"; prompt: FieldsPrompt; done: (values: string[] | null) => void }
  | { kind: "confirm"; confirmation: Confirmation; done: (ok: boolean) => void }
  | { kind: "pickDeck"; decks: readonly Deck[]; done: (deck: Deck | "new" | null) => void }
  | { kind: "pickIcon"; done: (icon: string | null) => void }
  | { kind: "cardForm"; form: CardFormRequest; done: () => void }
  | { kind: "sheet"; sheet: Sheet }
  | { kind: "card"; path: ValueStore<string | null> };

/** A short message in the corner, with an optional button. */
export interface Toast {
  id: number;
  message: string;
  action?: { label: string; run: () => void } | undefined;
}

export interface WebHostOptions {
  /** Where opened cards are remembered, for search. */
  recent?: RecentCards;
  /** Whether the person may only look at the cards (`Host.readOnly`). */
  readOnly?: boolean;
  /** Adds a deck of example cards while there are no decks (`Host.addSampleDeck`). */
  addSampleDeck?: () => Promise<string | null>;
  /** Whether a cover can be searched for or generated (`Host.findsPictures`); left out, it can. */
  findsPictures?: boolean;
  /** Whether videos play in the page (`Host.playsVideos`); left out, they do. */
  playsVideos?: boolean;
  /** Whether clicking a card's link copies it (`Host.copiesLinks`). */
  copiesLinks?: boolean;
  /** What people are told when they ask for something a web page leaves out. */
  elsewhere?: {
    /** Settings, which hold image search and generating covers. */
    settings: string;
    printing: string;
  };
}

const ELSEWHERE: Required<WebHostOptions>["elsewhere"] = {
  settings: "Image search and generating covers aren't available here.",
  printing: "Printing decks isn't available here.",
};

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

/** Lucide's name for an icon, from the kebab-case name Obsidian and Tracecards use. */
function lucideName(name: string): string {
  return name.replace(/(^|-)(\w)/g, (_, _dash: string, letter: string) => letter.toUpperCase());
}

/** Icons Tracecards draws that aren't Lucide's own, as the Obsidian plugin adds them. */
const OWN_ICONS: Record<string, string> = {
  tracecards: "GalleryVerticalEnd",
  "tracecards-deck": "Layers",
};

export class WebHost implements Host {
  readonly overlays = new ValueStore<readonly Overlay[]>([]);
  readonly toasts = new ValueStore<readonly Toast[]>([]);
  readonly readOnly: boolean;
  readonly addSampleDeck: (() => Promise<string | null>) | undefined;
  readonly findsPictures: boolean;
  readonly playsVideos: boolean;
  readonly copiesLinks: boolean;
  private readonly elsewhere: Required<WebHostOptions>["elsewhere"];

  constructor(
    protected readonly vault: FileVault,
    private readonly options: WebHostOptions = {},
  ) {
    this.readOnly = options.readOnly ?? false;
    this.addSampleDeck = options.addSampleDeck;
    this.findsPictures = options.findsPictures ?? true;
    this.playsVideos = options.playsVideos ?? true;
    this.copiesLinks = options.copiesLinks ?? false;
    this.elsewhere = options.elsewhere ?? ELSEWHERE;
  }

  private get files() {
    return this.vault.files;
  }

  // ---- What's shown

  readonly coverUrl = (card: Card) => this.vault.coverUrl(card);

  readonly openCard = (card: Card): void => {
    this.options.recent?.add(card.path);
    this.push({ kind: "card", path: new ValueStore<string | null>(card.path) });
  };

  readonly setIcon = (element: HTMLElement, icon: string): void => {
    const node = icons[(OWN_ICONS[icon] ?? lucideName(icon)) as keyof typeof icons] ?? icons.Square;
    const svg = createElement(node);
    svg.classList.add("svg-icon");
    element.replaceChildren(svg);
  };

  readonly showMenu = (entries: MenuEntry[], event: MouseEvent, anchor?: HTMLElement): void => {
    const box = anchor?.getBoundingClientRect();
    const x = box
      ? box.left
      : event.clientX || (event.target as HTMLElement).getBoundingClientRect().left;
    const y = box
      ? box.bottom + 4
      : event.clientY || (event.target as HTMLElement).getBoundingClientRect().bottom;
    this.push({ kind: "menu", entries, x, y });
  };

  readonly promptFields = (prompt: FieldsPrompt) =>
    new Promise<string[] | null>((done) => this.push({ kind: "fields", prompt, done }));

  readonly confirm = (confirmation: Confirmation) =>
    new Promise<boolean>((done) => this.push({ kind: "confirm", confirmation, done }));

  readonly pickIcon = () =>
    new Promise<string | null>((done) => this.push({ kind: "pickIcon", done }));

  readonly pickDeck = (decks: readonly Deck[]) =>
    new Promise<Deck | "new" | null>((done) => this.push({ kind: "pickDeck", decks, done }));

  readonly showCardForm = (form: CardFormRequest) =>
    new Promise<void>((done) => this.push({ kind: "cardForm", form, done }));

  readonly showSheet = (sheet: Sheet): void => this.push({ kind: "sheet", sheet });

  private nextToast = 0;
  readonly notify = (message: string): void => this.toast(message);

  /** Shows a message for a few seconds, with a button if `action` is given. */
  toast(message: string, action?: Toast["action"]): void {
    const id = ++this.nextToast;
    this.toasts.set([...this.toasts.getSnapshot(), { id, message, action }]);
    setTimeout(() => this.dismiss(id), action ? 6000 : 4000);
  }

  dismiss(id: number): void {
    this.toasts.set(this.toasts.getSnapshot().filter((toast) => toast.id !== id));
  }

  readonly modKey = (key: string) => `${isMac ? "⌘" : "Ctrl"} ${key.toUpperCase()}`;

  push(overlay: Overlay): void {
    this.overlays.set([...this.overlays.getSnapshot(), overlay]);
  }

  close(overlay: Overlay): void {
    this.overlays.set(this.overlays.getSnapshot().filter((shown) => shown !== overlay));
  }

  // ---- Services a web page doesn't offer

  readonly videoTitle = async (url: string): Promise<string | null> => {
    try {
      const res = await fetch(
        `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`,
      );
      if (!res.ok) return null;
      const { title } = (await res.json()) as { title?: unknown };
      return typeof title === "string" ? title : null;
    } catch {
      return null;
    }
  };

  readonly pixabayKey = () => null;
  readonly geminiKey = () => null;
  readonly generateSettings = () => DEFAULT_GENERATE_SETTINGS;
  readonly saveGenerateSettings = () => undefined;
  readonly titleCase = () => DEFAULT_TITLE_CASE;
  readonly openSettings = () => this.notify(this.elsewhere.settings);

  readonly send = async ({ url, method, headers, body }: HttpRequest): Promise<HttpResponse> => {
    const res = await fetch(url, {
      method: method ?? "GET",
      headers: { ...headers, ...(body ? { "Content-Type": body.contentType } : {}) },
      body: body?.data ?? null,
    });
    return {
      status: res.status,
      contentType: res.headers.get("content-type") ?? "",
      body: await res.arrayBuffer(),
    };
  };

  readonly printing: Printing = {
    keys: () => null,
    session: () => null,
    setSession: () => undefined,
    signInPostback: "",
    signIn: async () => null,
    openUrl: (url) => void window.open(url, "_blank", "noopener"),
    coverBitmap: async () => null,
    faceTheme: () => "dark",
    setFaceTheme: () => undefined,
    chosenBack: () => "",
    setChosenBack: () => undefined,
    customBacks: async () => [],
    readBack: async () => null,
    backUrl: () => null,
    backCrop: () => undefined,
    setBackCrop: () => undefined,
    addBack: async () => null,
    removeBack: async () => undefined,
    savePdf: async () => null,
  };

  readonly showPrintDialog = (): void => this.notify(this.elsewhere.printing);

  // ---- Changes to the vault. Each tells the user when it fails and resolves to whether it worked.

  readonly createFolder = (): void => undefined;

  readonly createDeck = (name: string) =>
    this.attempt("create the deck", () => this.files.addFolder(name));

  readonly renameDeck = (deck: Deck, name: string) =>
    this.attempt("rename the deck", () => this.files.move(deck.name, name));

  readonly trashDeck = (deck: Deck) =>
    this.attempt("delete the deck", () => this.files.trash(deck.name));

  readonly updateDecks = (updates: DeckUpdate[]) =>
    this.attempt("change the deck", async () => {
      for (const { deck, icon, rank, pad } of updates) {
        const path = `${deck.name}/${DECK_FILE}`;
        const change = (frontmatter: Frontmatter) => {
          if (icon !== undefined) frontmatter.icon = icon;
          if (rank !== undefined) setRank(frontmatter, rank);
          if (pad !== undefined) setPad(frontmatter, pad);
        };
        if (await this.files.exists(path)) await this.changeFrontmatter(path, change);
        else {
          const fields: Frontmatter = {};
          change(fields);
          await this.files.writeText(path, newFile(fields));
        }
      }
    });

  readonly updateCards = (updates: CardUpdate[]) =>
    this.attempt("move the card", async () => {
      for (const { card, rank } of updates) {
        await this.writeCard(card, (frontmatter) => {
          if (rank !== undefined) setRank(frontmatter, rank);
        });
      }
    });

  readonly createCard = async ({
    deck,
    title,
    description,
    rank,
    cover,
    bookmarks,
  }: NewCard): Promise<string | null> => {
    const path = `${deck.name}/${title}.md`;
    if (await this.files.exists(path)) {
      this.notify(`A card called “${title}” is already in ${deck.name}.`);
      return null;
    }
    const ok = await this.attempt("save the card", async () => {
      const image = cover && (await this.saveCoverImage(cover.image, title));
      const text = newCardFile({
        id: newId(),
        created: new Date(),
        description,
        cover: image ?? undefined,
        coverCrop: cover?.crop,
        rank,
        bookmarks,
      });
      await this.files.writeText(path, text);
    });
    return ok ? path : null;
  };

  readonly editCard = (card: Card, { title, description, cover, bookmarks }: CardEdit) =>
    this.attempt("save the card", async () => {
      const image =
        cover && "image" in cover
          ? await this.saveCoverImage(cover.image, title ?? card.title)
          : null;
      if (description !== undefined || cover !== undefined || bookmarks) {
        await this.writeCard(card, (frontmatter) => {
          if (description !== undefined) setDescription(frontmatter, description);
          for (const url of bookmarks?.remove ?? []) removeBookmark(frontmatter, url);
          for (const bookmark of bookmarks?.add ?? []) addBookmark(frontmatter, bookmark);
          if (cover === null) setCover(frontmatter, null);
          else if (cover) {
            if (image) setCover(frontmatter, image);
            setCoverCrop(frontmatter, cover.crop);
          }
        });
      }
      if (title !== undefined && title !== card.title) {
        const folder = card.path.slice(0, card.path.lastIndexOf("/") + 1);
        await this.files.move(card.path, `${folder}${title}.md`);
      }
    });

  readonly moveCard = (card: Card, deck: Deck, rank: number | undefined) =>
    this.attempt("move the card", async () => {
      const name = card.path.slice(card.path.lastIndexOf("/") + 1);
      const path = `${deck.name}/${name}`;
      if (path !== card.path && (await this.files.exists(path))) {
        throw new Error(`a card called “${card.title}” is already in ${deck.name}`);
      }
      await this.files.move(card.path, path);
      if (rank !== card.rank)
        await this.changeFrontmatter(path, (frontmatter) => setRank(frontmatter, rank));
    });

  readonly trashCard = (card: Card) =>
    this.attempt("delete the card", () => this.files.trash(card.path));

  readonly addBookmark = (card: Card, bookmark: BookmarkFields) =>
    this.attempt("add the link", () =>
      this.writeCard(card, (frontmatter) => addBookmark(frontmatter, bookmark)),
    );

  readonly editBookmark = (card: Card, url: string, bookmark: BookmarkFields) =>
    this.attempt("change the link", () =>
      this.writeCard(card, (frontmatter) => editBookmark(frontmatter, url, bookmark)),
    );

  readonly removeBookmark = (card: Card, url: string) =>
    this.attempt("remove the link", () =>
      this.writeCard(card, (frontmatter) => removeBookmark(frontmatter, url)),
    );

  readonly setPrimaryBookmark = (card: Card, url: string | null) =>
    this.attempt("change the link", () =>
      this.writeCard(card, (frontmatter) => setPrimaryBookmark(frontmatter, url)),
    );

  /** Writes the card's note: the text after its frontmatter. */
  async writeBody(card: Card, body: string): Promise<void> {
    const text = (await this.files.get(card.path))?.text ?? "";
    const { frontmatter } = splitFrontmatter(text);
    await this.files.writeText(
      card.path,
      frontmatter === null ? body : `---\n${frontmatter}---\n${body}`,
    );
  }

  // ---- Helpers

  protected async attempt(what: string, work: () => Promise<unknown>): Promise<boolean> {
    try {
      await work();
      return true;
    } catch (error) {
      this.notify(`Couldn't ${what}: ${error instanceof Error ? error.message : String(error)}`);
      return false;
    }
  }

  /** Changes a markdown file's frontmatter, keeping its other fields and its body. */
  private async changeFrontmatter(
    path: string,
    change: (frontmatter: Frontmatter) => void,
  ): Promise<void> {
    const file = await this.files.get(path);
    if (!file) throw new Error(`${path} no longer exists`);
    const { frontmatter, body } = splitFrontmatter(file.text ?? "");
    const parsed =
      frontmatter === null ? ({ ok: true, data: {} } as const) : parseFrontmatter(frontmatter);
    if (!parsed.ok) throw new Error(`its properties can't be read (${parsed.error})`);
    change(parsed.data);
    await this.files.writeText(path, newFile(parsed.data, body));
  }

  /** Changes the card's frontmatter, giving it an id of its own when it has none. */
  private writeCard(card: Card, change: (frontmatter: Frontmatter) => void): Promise<void> {
    return this.changeFrontmatter(card.path, (frontmatter) => {
      change(frontmatter);
      ensureId(frontmatter, card, this.vault.decks, newId);
    });
  }

  /** Saves a cover image in the attachments folder under a name no other file has. Resolves to the name. */
  private async saveCoverImage(image: CoverImage, title: string): Promise<string> {
    const taken = new Set(
      [...this.vault.byPath.keys()].map((path) =>
        path.slice(path.lastIndexOf("/") + 1).toLowerCase(),
      ),
    );
    const name = coverFileName(title, image.extension, (candidate) =>
      taken.has(candidate.toLowerCase()),
    );
    if (!this.vault.byPath.has(ATTACHMENTS)) await this.files.addFolder(ATTACHMENTS);
    await this.files.writeBlob(`${ATTACHMENTS}/${name}`, image.data);
    return name;
  }
}
