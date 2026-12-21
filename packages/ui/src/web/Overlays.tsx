// Menus, dialogs, messages and the open card, shown over the screens. Obsidian draws these for
// the plugin; here they're plain elements with Obsidian's classes, so the same styles apply
// (web.css draws them).
import type { Deck } from "@tracecards/core";
import { icons } from "lucide";
import { type ReactNode, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { DISCARD_CHANGES } from "../cardActions";
import { CardForm } from "../CardForm";
import { CardScreen } from "../CardScreen";
import { type MenuEntry, useHost } from "../host";
import type { ValueStore } from "../store";
import { ICONS } from "../icons";
import type { Overlay, WebHost } from "./host";
import { noteEditor } from "#note-editor";
import type { FileVault } from "./vault";

interface OverlaysProps {
  host: WebHost;
  vault: FileVault;
}

export function Overlays({ host, vault }: OverlaysProps) {
  const overlays = useSyncExternalStore(host.overlays.subscribe, host.overlays.getSnapshot);
  const toasts = useSyncExternalStore(host.toasts.subscribe, host.toasts.getSnapshot);
  return (
    <>
      {overlays.map((overlay, index) => (
        <OverlayView key={index} overlay={overlay} host={host} vault={vault} />
      ))}
      <div className="tracecards-web-toasts" role="status">
        {toasts.map((toast) => (
          <div key={toast.id} className="tracecards-web-toast">
            {toast.message}
            {toast.action ? (
              <button
                type="button"
                onClick={() => {
                  toast.action?.run();
                  host.dismiss(toast.id);
                }}
              >
                {toast.action.label}
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </>
  );
}

function OverlayView({ overlay, host, vault }: { overlay: Overlay } & OverlaysProps) {
  const close = () => host.close(overlay);
  switch (overlay.kind) {
    case "menu":
      return <Menu entries={overlay.entries} x={overlay.x} y={overlay.y} onClose={close} />;
    case "confirm": {
      const { confirmation, done } = overlay;
      const answer = (ok: boolean) => {
        close();
        done(ok);
      };
      return (
        <Modal title={confirmation.title} onClose={() => answer(false)}>
          <p>{confirmation.message}</p>
          <div className="modal-button-container">
            <button
              type="button"
              className={confirmation.destructive ? "mod-warning" : "mod-cta"}
              onClick={() => answer(true)}
            >
              {confirmation.cta}
            </button>
            <button type="button" onClick={() => answer(false)}>
              Cancel
            </button>
          </div>
        </Modal>
      );
    }
    case "fields":
      return <FieldsDialog overlay={overlay} onClose={close} />;
    case "pickDeck":
      return <DeckPicker decks={overlay.decks} onPick={(deck) => (close(), overlay.done(deck))} />;
    case "pickIcon":
      return <IconPicker onPick={(icon) => (close(), overlay.done(icon))} />;
    case "sheet":
      return (
        <Modal title={overlay.sheet.title} onClose={close}>
          {overlay.sheet.render(close)}
        </Modal>
      );
    case "cardForm":
      return <CardFormDialog overlay={overlay} onClose={close} host={host} />;
    case "card":
      return <CardDialog overlay={overlay} onClose={close} host={host} vault={vault} />;
  }
}

/** Whether the page was last used with keys rather than a pointer, so a dialog knows if it was
    opened from the keyboard. The focused element's `:focus-visible` can't say: after a dialog
    closed with a key and put the focus back, the browser counts that focus as the keyboard's, and
    clicking the same element again doesn't change it. */
let keysLast = false;
if (typeof window !== "undefined") {
  window.addEventListener("keydown", () => (keysLast = true), true);
  window.addEventListener("pointerdown", () => (keysLast = false), true);
}

/** A modal like Obsidian's: a dimmed background, the box, and a close button. Esc closes it. */
export function Modal({
  title,
  className = "",
  onClose,
  children,
}: {
  title?: string;
  className?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  // What had the focus as the dialog opened, read as it first draws: by the time this effect
  // runs, what's inside may have taken the focus in effects of its own, such as the card's note.
  // And whether it showed the keyboard's focus ring. Opened with the mouse, the focus comes back
  // without one, though the dialog was closed with Enter or Esc.
  const [{ previous, ring }] = useState(() => {
    const active = document.activeElement as HTMLElement | null;
    return { previous: active, ring: keysLast && (active?.matches(":focus-visible") ?? false) };
  });
  useEffect(() => {
    const first = box.current?.querySelector<HTMLElement>(
      "input, textarea, [contenteditable='true'], button.mod-cta",
    );
    (first ?? box.current)?.focus();
    return () => {
      if (!previous?.focus) return;
      if (!ring) {
        previous.classList.add("tracecards-web-quiet-focus");
        previous.addEventListener(
          "blur",
          () => previous.classList.remove("tracecards-web-quiet-focus"),
          { once: true },
        );
      }
      previous.focus({ preventScroll: true });
    };
  }, [previous, ring]);
  return (
    <div
      className={`modal-container mod-dim ${className}`}
      onKeyDown={(event) => event.key === "Escape" && (event.stopPropagation(), onClose())}
    >
      <div className="modal-bg" onClick={onClose} />
      <div
        className="modal"
        ref={box}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <button type="button" className="modal-close-button" aria-label="Close" onClick={onClose} />
        {title ? <div className="modal-title">{title}</div> : null}
        <div className="modal-content">{children}</div>
      </div>
    </div>
  );
}

function Menu({
  entries,
  x,
  y,
  onClose,
}: {
  entries: MenuEntry[];
  x: number;
  y: number;
  onClose: () => void;
}) {
  const host = useHost();
  const menu = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: x, top: y });
  useEffect(() => {
    const box = menu.current?.getBoundingClientRect();
    if (box) {
      setPosition({
        left: Math.max(8, Math.min(x, innerWidth - box.width - 8)),
        top: Math.max(8, Math.min(y, innerHeight - box.height - 8)),
      });
    }
    menu.current?.querySelector<HTMLElement>(".menu-item:not(.is-disabled)")?.focus();
    const away = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node)) onClose();
    };
    addEventListener("pointerdown", away, true);
    return () => removeEventListener("pointerdown", away, true);
  }, [x, y, onClose]);
  const onKeyDown = (event: React.KeyboardEvent) => {
    const items = [
      ...(menu.current?.querySelectorAll<HTMLElement>(".menu-item:not(.is-disabled)") ?? []),
    ];
    const at = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === "Escape") onClose();
    else if (event.key === "ArrowDown" || event.key === "j")
      items[(at + 1) % items.length]?.focus();
    else if (event.key === "ArrowUp" || event.key === "k")
      items[(at - 1 + items.length) % items.length]?.focus();
    else return;
    event.preventDefault();
  };
  const render = (list: MenuEntry[], depth = 0): ReactNode[] =>
    list.map((entry, index) => {
      if (entry === "separator")
        return <div key={`${depth}-${index}`} className="menu-separator" />;
      if ("heading" in entry)
        return (
          <div key={`${depth}-${index}`} className="menu-heading">
            {entry.heading}
          </div>
        );
      if ("entries" in entry) {
        return (
          <div key={`${depth}-${index}`} className="tracecards-web-submenu">
            <div className="menu-heading">{entry.title}</div>
            {render(entry.entries, depth + 1)}
          </div>
        );
      }
      return (
        <div
          key={`${depth}-${index}`}
          className={`menu-item${entry.warning ? " is-warning" : ""}${entry.checked ? " mod-checked" : ""}${entry.disabled ? " is-disabled" : ""}`}
          tabIndex={-1}
          role="menuitem"
          aria-disabled={entry.disabled || undefined}
          onClick={() => !entry.disabled && (onClose(), entry.onClick())}
          onKeyDown={(event) =>
            !entry.disabled &&
            (event.key === "Enter" || event.key === " ") &&
            (event.preventDefault(), onClose(), entry.onClick())
          }
        >
          <span
            className="menu-item-icon"
            ref={(element) => {
              if (element) host.setIcon(element, entry.icon);
            }}
          />
          <span className="menu-item-title">{entry.title}</span>
          {entry.checked ? <span className="menu-item-check">✓</span> : null}
        </div>
      );
    });
  return (
    <div className="menu" ref={menu} role="menu" style={position} onKeyDown={onKeyDown}>
      {render(entries)}
    </div>
  );
}

function FieldsDialog({
  overlay,
  onClose,
}: {
  overlay: Extract<Overlay, { kind: "fields" }>;
  onClose: () => void;
}) {
  const { prompt, done } = overlay;
  const [values, setValues] = useState(() => prompt.fields.map((field) => field.value ?? ""));
  const [problem, setProblem] = useState<{ field: number; message: string } | null>(null);
  const cancel = () => (onClose(), done(null));
  const submit = (event: { preventDefault: () => void }) => {
    event.preventDefault();
    const found = prompt.validate(values);
    if (found) return setProblem(found);
    onClose();
    done(values);
  };
  return (
    <Modal title={prompt.title} onClose={cancel}>
      <form onSubmit={submit} className="tracecards-web-fields">
        {prompt.fields.map((field, index) => (
          <label key={index} className="tracecards-web-field">
            {field.label ? <span>{field.label}</span> : null}
            <input
              type="text"
              value={values[index]}
              placeholder={field.placeholder}
              aria-invalid={problem?.field === index}
              onChange={(event) => {
                setValues(values.map((value, at) => (at === index ? event.target.value : value)));
                setProblem(null);
              }}
            />
            {problem?.field === index ? (
              <span className="tracecards-web-field-error">{problem.message}</span>
            ) : null}
          </label>
        ))}
        <div className="modal-button-container">
          <button type="submit" className="mod-cta">
            {prompt.cta}
          </button>
          <button type="button" onClick={cancel}>
            Cancel
          </button>
        </div>
      </form>
    </Modal>
  );
}

/** A searchable list, like Obsidian's suggest modals. */
function Suggest<T>({
  placeholder,
  items,
  label,
  icon,
  onPick,
}: {
  placeholder: string;
  items: (query: string) => T[];
  label: (item: T) => string;
  icon?: (item: T) => string;
  onPick: (item: T | null) => void;
}) {
  const host = useHost();
  const [query, setQuery] = useState("");
  const [at, setAt] = useState(0);
  const shown = useMemo(() => items(query), [items, query]);
  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown") setAt((at + 1) % Math.max(1, shown.length));
    else if (event.key === "ArrowUp") setAt((at - 1 + shown.length) % Math.max(1, shown.length));
    else if (event.key === "Enter" && shown[at] !== undefined) onPick(shown[at]);
    else return;
    event.preventDefault();
  };
  return (
    <Modal className="tracecards-web-suggest" onClose={() => onPick(null)}>
      <input
        className="prompt-input"
        autoFocus
        placeholder={placeholder}
        value={query}
        onChange={(event) => (setQuery(event.target.value), setAt(0))}
        onKeyDown={onKeyDown}
      />
      <div className="prompt-results">
        {shown.map((item, index) => (
          <div
            key={label(item)}
            className={`suggestion-item${index === at ? " is-selected" : ""}`}
            onMouseEnter={() => setAt(index)}
            onClick={() => onPick(item)}
          >
            {icon ? (
              <span
                className="suggestion-icon"
                ref={(element) => {
                  if (element) host.setIcon(element, icon(item));
                }}
              />
            ) : null}
            {label(item)}
          </div>
        ))}
      </div>
    </Modal>
  );
}

/** Decks that aren't on the pad, to attach one, or a new deck, as the Obsidian plugin's picker
    (apps/obsidian/src/modals.ts) offers them. */
function DeckPicker({
  decks,
  onPick,
}: {
  decks: readonly Deck[];
  onPick: (deck: Deck | "new" | null) => void;
}) {
  type Choice = Deck | "new";
  const items = (query: string): Choice[] => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const matching = decks.filter((deck) =>
      words.every((word) => deck.name.toLowerCase().includes(word)),
    );
    // As in the card search: first until something is typed, then after the matches, so Enter
    // picks the best one.
    return words.length === 0 ? ["new", ...matching] : [...matching, "new"];
  };
  return (
    <Suggest<Choice>
      placeholder="Search decks to attach, or create a new one"
      items={items}
      label={(item) => (item === "new" ? "New deck…" : item.name)}
      icon={(item) => (item === "new" ? ICONS.add : (item.icon ?? ICONS.deck))}
      onPick={onPick}
    />
  );
}

/** Every Lucide icon, by the kebab-case name the vault stores. */
const ICON_NAMES = Object.keys(icons).map((name) =>
  name
    .replace(/[A-Z]/g, (letter, at: number) => (at ? "-" : "") + letter.toLowerCase())
    .replace(/([a-z])(\d)/g, "$1-$2"),
);

function IconPicker({ onPick }: { onPick: (icon: string | null) => void }) {
  const items = (query: string) =>
    ICON_NAMES.filter((name) =>
      name.includes(query.toLowerCase().trim().replace(/\s+/g, "-")),
    ).slice(0, 60);
  return (
    <Suggest<string>
      placeholder="Find an icon"
      items={items}
      label={(name) => name}
      icon={(name) => name}
      onPick={onPick}
    />
  );
}

/** A phone's width, where the card form writes the title and description on the card. */
const PHONE = "(max-width: 600px)";

function CardFormDialog({
  overlay,
  onClose,
  host,
}: {
  overlay: Extract<Overlay, { kind: "cardForm" }>;
  onClose: () => void;
  host: WebHost;
}) {
  const dirty = useRef(false);
  const finish = () => (onClose(), overlay.done());
  const tryClose = async () => {
    if (!dirty.current || (await host.confirm(DISCARD_CHANGES))) finish();
  };
  return (
    <Modal className="tracecards-card-form-modal" onClose={() => void tryClose()}>
      <CardForm
        request={overlay.form}
        onDirtyChange={(value) => {
          dirty.current = value;
        }}
        onSaved={finish}
        // On a phone the title and description are written on the card, with no separate fields.
        textOnCard={matchMedia(PHONE).matches}
      />
    </Modal>
  );
}

function CardDialog({
  overlay,
  onClose,
  host,
  vault,
}: { overlay: Extract<Overlay, { kind: "card" }> } & OverlaysProps & { onClose: () => void }) {
  return (
    <Modal className="tracecards-card-modal" onClose={onClose}>
      <CardView path={overlay.path} host={host} vault={vault} onClose={onClose} />
    </Modal>
  );
}

/** A card opened, with its note: in the card dialog, or filling a page of its own. The note is
    the card's markdown, saved as it's typed. It follows changes made
    elsewhere and never saves over one: if both changed it, the latest is shown and the person's
    text is kept beside it to copy back. A card renamed or moved while it's open stays open, as
    `path` follows it by its id; `path` turns null if the card is gone. */
export function CardView({
  path,
  host,
  vault,
  onClose,
}: OverlaysProps & { path: ValueStore<string | null>; onClose: () => void }) {
  const note = useMemo(
    () => (host.readOnly ? noteText : noteBox)(host, vault, () => path.getSnapshot()),
    [path, vault, host],
  );
  useEffect(() => vault.subscribe(note.follow), [vault, note]);
  useEffect(() => {
    const cards = () => vault.decks.flatMap((deck) => deck.cards);
    const id = cards().find((one) => one.path === path.getSnapshot())?.id;
    return vault.subscribe(() => {
      const now = path.getSnapshot();
      if (now !== null && vault.byPath.has(now)) return;
      path.set((id && cards().find((one) => one.id === id)?.path) || null);
    });
  }, [path, vault]);
  // The cursor goes in the note as the card opens, so it can be typed in straight away. Not on
  // touch screens, where that would bring up the keyboard over the card: a tap in the note does.
  useEffect(() => {
    if (!matchMedia("(pointer: coarse)").matches) note.focus?.();
  }, [note]);
  return (
    <CardScreen
      store={vault}
      path={path}
      note={note.element}
      focusNote={note.focus}
      onClose={onClose}
    />
  );
}

/** The open card's note for someone who may only look at the cards, with
    nothing to type in, and following changes made elsewhere. */
function noteText(_host: WebHost, vault: FileVault, path: () => string | null) {
  const element = document.createElement("div");
  element.className = "tracecards-web-note is-read-only";
  const body = () => {
    const card = vault.decks.flatMap((deck) => deck.cards).find((one) => one.path === path());
    return card ? vault.body(card) : "";
  };
  const text = noteEditor({ text: body(), placeholder: "No note yet.", readOnly: true });
  element.append(text.element);
  const follow = () => {
    const latest = body();
    if (latest !== text.text()) text.setText(latest);
  };
  return { element, follow, focus: undefined };
}

/** The open card's note box. `follow` takes in changes to the note made elsewhere: straight away
    if nothing typed is waiting to be saved. If something is, the latest note is shown and the
    person's unsaved text is kept beside it to copy back, so neither is lost and nobody has to
    choose between versions they can't see. */
function noteBox(host: WebHost, vault: FileVault, path: () => string | null) {
  const card = () => vault.decks.flatMap((deck) => deck.cards).find((one) => one.path === path());
  const saved = () => {
    const now = card();
    return now ? vault.body(now) : null;
  };
  const element = document.createElement("div");
  element.className = "tracecards-web-note";
  const conflict = document.createElement("div");
  conflict.className = "tracecards-web-note-conflict";
  conflict.hidden = true;
  const head = document.createElement("div");
  const message = document.createElement("span");
  message.textContent =
    "This note was changed somewhere else, so the latest is shown. Your text wasn't saved:";
  const copy = document.createElement("button");
  copy.type = "button";
  copy.textContent = "Copy";
  const done = document.createElement("button");
  done.type = "button";
  done.textContent = "Done";
  head.append(message, copy, done);
  const yours = document.createElement("textarea");
  yours.readOnly = true;
  yours.setAttribute("aria-label", "Your text, not saved");
  conflict.append(head, yours);

  /** The saved note the box's text builds on, and the text on its way to being saved. */
  let base = saved() ?? "";
  let sending: string | null = null;
  /** Whether more was typed while a save was on its way, to save once it's done. */
  let again = false;
  let timer = 0;
  const text = noteEditor({
    text: base,
    onType: () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void save(), 400);
    },
  });
  element.append(conflict, text.element);

  /** Shows the latest note, keeping the person's unsaved text beside it. */
  const keepAside = (latest: string) => {
    window.clearTimeout(timer);
    timer = 0;
    again = false;
    yours.value = text.text();
    copy.textContent = "Copy";
    conflict.hidden = false;
    base = latest;
    text.setText(latest);
  };

  const save = async () => {
    timer = 0;
    // One save at a time: a store that numbers versions (Confluence) refuses a second save made
    // before the first comes back, as if the note had been changed elsewhere.
    if (sending !== null) {
      again = true;
      return;
    }
    const now = card();
    if (!now) return;
    const latest = vault.body(now);
    if (latest !== base && latest !== text.text()) return keepAside(latest);
    const value = text.text();
    sending = value;
    try {
      await host.writeBody(now, value);
      base = value;
    } catch (error) {
      // Refused as changed elsewhere: the latest comes through `follow`, which keeps this aside.
      if (!changedElsewhere(error))
        host.notify(
          `Couldn't save the note: ${error instanceof Error ? error.message : String(error)}`,
        );
    } finally {
      sending = null;
      if (again) {
        again = false;
        if (!timer) void save();
      }
    }
  };
  copy.addEventListener("click", () => {
    navigator.clipboard.writeText(yours.value).then(
      () => (copy.textContent = "Copied"),
      // Where the page may not use the clipboard, the text is selected to copy by hand.
      () => yours.select(),
    );
  });
  done.addEventListener("click", () => {
    conflict.hidden = true;
    yours.value = "";
  });

  const follow = () => {
    const latest = saved();
    if (latest === null || latest === base) return;
    // The person's own save coming back, or the same text saved elsewhere.
    if (latest === sending || latest === text.text()) {
      base = latest;
      return;
    }
    if (timer || sending !== null || text.text() !== base) return keepAside(latest);
    base = latest;
    text.setText(latest);
  };
  return { element, follow, focus: () => text.focus() };
}

/** Whether a store refused a change because the file was changed elsewhere (`FileStore`). */
function changedElsewhere(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { changedElsewhere?: unknown }).changedElsewhere === true
  );
}
