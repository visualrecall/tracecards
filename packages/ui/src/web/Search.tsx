// The search window, opened with Cmd/Ctrl K, as the Obsidian plugin's search (apps/obsidian/src/
// SearchModal.ts). Before anything is typed it offers a new card, where cards can be made, and the
// cards opened last; typing finds cards by title, and after `#` decks by name. Each card shows a
// small cover, its title with the matched letters highlighted, and its deck.
import type { Card, Deck } from "@tracecards/core";
import { coverPosition, coverSource, placeholderLetter } from "../Cover";
import type { Host } from "../host";
import { ICONS } from "../icons";
import { type CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import {
  type CardResult,
  type DeckResult,
  recentResults,
  searchCards,
  searchDecks,
} from "./cardSearch";
import type { RecentCards } from "./recent";

/** Typed at the start, searches decks instead. */
const DECK_PREFIX = "#";
/** How many recent cards show before anything is typed. */
const RECENT_RESULTS = 4;

type Result = ({ kind: "card" } & CardResult) | ({ kind: "deck" } & DeckResult) | { kind: "new" };

interface SearchProps {
  /** The host of the cards searched, which gives their covers and icons. */
  host: Host;
  decks: readonly Deck[];
  recent: RecentCards;
  placeholder: string;
  onChooseCard: (card: Card) => void;
  onChooseDeck: (deck: Deck) => void;
  /** Offered before anything is typed, where cards can be made. */
  onNewCard?: () => void;
  onClose: () => void;
  /** Typed in already: `#` searches decks. */
  initialQuery?: string;
}

export function Search({
  host,
  decks,
  recent,
  placeholder,
  onChooseCard,
  onChooseDeck,
  onNewCard,
  onClose,
  initialQuery = "",
}: SearchProps) {
  const [query, setQuery] = useState(initialQuery);
  const [typed, setTyped] = useState(false);
  const [at, setAt] = useState(0);
  const results = useMemo((): Result[] => {
    const trimmed = query.trim();
    if (trimmed.startsWith(DECK_PREFIX)) {
      return searchDecks(decks, trimmed.slice(DECK_PREFIX.length)).map((result) => ({
        kind: "deck",
        ...result,
      }));
    }
    if (trimmed === "") {
      const recentCards = recentResults(decks, recent.list, RECENT_RESULTS).map((result) => ({
        kind: "card" as const,
        ...result,
      }));
      return onNewCard && !host.readOnly && !typed
        ? [{ kind: "new" }, ...recentCards]
        : recentCards;
    }
    return searchCards(decks, trimmed).map((result) => ({ kind: "card", ...result }));
  }, [decks, recent, query, typed, onNewCard, host]);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    list.current?.querySelector(".is-selected")?.scrollIntoView({ block: "nearest" });
  }, [at]);

  const choose = (result: Result) => {
    if (result.kind === "new") onNewCard?.();
    else if (result.kind === "deck") onChooseDeck(result.deck);
    else onChooseCard(result.card);
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    const count = results.length;
    if (event.key === "ArrowDown" || (event.ctrlKey && event.key === "n"))
      setAt((at + 1) % Math.max(1, count));
    else if (event.key === "ArrowUp" || (event.ctrlKey && event.key === "p"))
      setAt((at - 1 + count) % Math.max(1, count));
    else if (event.key === "Enter" && results[at]) choose(results[at]);
    else if (event.key === "Escape") onClose();
    else return;
    event.preventDefault();
    event.stopPropagation();
  };

  return (
    <div className="modal-container mod-dim tracecards-web-search">
      <div className="modal-bg" onClick={onClose} />
      <div className="modal" role="dialog" aria-modal="true" aria-label={placeholder}>
        <input
          className="prompt-input"
          autoFocus
          placeholder={placeholder}
          value={query}
          role="combobox"
          aria-expanded={results.length > 0}
          aria-controls="tracecards-web-search-results"
          aria-activedescendant={results[at] ? `tracecards-web-search-${at}` : undefined}
          onChange={(event) => {
            setQuery(event.target.value);
            if (event.target.value.trim() !== "") setTyped(true);
            setAt(0);
          }}
          onKeyDown={onKeyDown}
        />
        {results.length === 0 && query.trim() === "" ? null : (
          <div
            className="prompt-results"
            id="tracecards-web-search-results"
            role="listbox"
            ref={list}
          >
            {results.length === 0 ? (
              <div className="tracecards-web-search-empty">Nothing found.</div>
            ) : (
              results.map((result, index) => (
                <div
                  key={
                    result.kind === "card"
                      ? result.card.path
                      : result.kind === "deck"
                        ? `#${result.deck.name}`
                        : "new"
                  }
                  id={`tracecards-web-search-${index}`}
                  role="option"
                  aria-selected={index === at}
                  className={`suggestion-item tracecards-search-result${index === at ? " is-selected" : ""}`}
                  onMouseMove={() => index !== at && setAt(index)}
                  onClick={() => choose(result)}
                >
                  <Row host={host} result={result} />
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Row({ host, result }: { host: Host; result: Result }) {
  if (result.kind === "new") {
    return (
      <>
        <HostIcon host={host} className="tracecards-cover tracecards-search-new" icon={ICONS.add} />
        <div className="suggestion-title">New card</div>
      </>
    );
  }
  if (result.kind === "deck") {
    return (
      <>
        <HostIcon
          host={host}
          className="tracecards-search-icon"
          icon={result.deck.icon ?? ICONS.deck}
        />
        <div className="suggestion-title">
          <Highlighted text={result.deck.name} matched={result.matched} />
        </div>
      </>
    );
  }
  return (
    <>
      <SmallCover host={host} card={result.card} title={result.title} />
      <div className="suggestion-content">
        <div className="suggestion-title">
          <Highlighted text={result.title} matched={result.matched} />
        </div>
        <div className="suggestion-note">{result.deck}</div>
      </div>
    </>
  );
}

function HostIcon({ host, className, icon }: { host: Host; className: string; icon: string }) {
  return (
    <div className={className} ref={(element) => void (element && host.setIcon(element, icon))} />
  );
}

/** The card's cover in a small 3:2 frame, cropped as the card is, or its title's first letter. */
export function SmallCover({ host, card, title }: { host: Host; card: Card; title: string }) {
  const [style, setStyle] = useState<CSSProperties | null>(null);
  const [failed, setFailed] = useState(false);
  const source = coverSource(host, card);
  return (
    <div className="tracecards-cover">
      {source && !failed ? (
        <img
          className={`tracecards-cover-image${style ? " is-loaded" : ""}`}
          src={source.url}
          alt=""
          draggable={false}
          style={style ?? undefined}
          onLoad={(event) => {
            const image = event.currentTarget;
            setStyle(coverPosition(source.crop, image.naturalWidth, image.naturalHeight));
          }}
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="tracecards-cover-placeholder">{placeholderLetter(title)}</div>
      )}
    </div>
  );
}

/** The text with the matched letters marked, as Obsidian's quick switcher shows them. */
export function Highlighted({ text, matched }: { text: string; matched: number[] }) {
  if (matched.length === 0) return <>{text}</>;
  const marks = new Set(matched);
  const parts: { text: string; mark: boolean }[] = [];
  for (let index = 0; index < text.length; index++) {
    const letter = text[index]!;
    const mark = marks.has(index);
    const last = parts[parts.length - 1];
    if (last && last.mark === mark) last.text += letter;
    else parts.push({ text: letter, mark });
  }
  return (
    <>
      {parts.map((part, index) =>
        part.mark ? (
          <span key={index} className="suggestion-highlight">
            {part.text}
          </span>
        ) : (
          part.text
        ),
      )}
    </>
  );
}
