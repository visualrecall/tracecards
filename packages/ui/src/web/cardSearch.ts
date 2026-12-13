// Search over a pad's cards and decks, as the Obsidian plugin's search finds them with Obsidian's
// fuzzy search (apps/obsidian/src/SearchModal.ts): the query's letters in order in a card's title
// or a deck's name, not necessarily side by side, with the matched letters returned to highlight.
// The plugin looks at titles only; here a card whose description holds every word of the query
// shows too, below the titles, since a short title doesn't always say what a card is about.
import { type Card, cardDeckName, type Deck } from "@tracecards/core";
import { DEFAULT_TITLE_CASE, shownTitle } from "../titleCase";

export interface Match {
  /** Indexes of the text's letters the query matched, to highlight. */
  matched: number[];
  score: number;
}

export interface CardResult extends Match {
  card: Card;
  /** The title as the card shows it, which `matched` indexes. */
  title: string;
  deck: string;
}

export interface DeckResult extends Match {
  deck: Deck;
}

/** At most this many cards and decks show, as in the plugin. */
const CARD_RESULTS = 5;
const DECK_RESULTS = 7;

const WORD = /[\p{L}\p{N}]+/gu;
const isWordStart = (text: string, at: number) =>
  at === 0 || !/[\p{L}\p{N}]/u.test(text[at - 1] ?? "");

/**
 * The query's letters (spaces aside) found in order in the text. The query as typed, side by side,
 * scores most; then letters that follow each other and start words score more than scattered ones.
 * Null when a letter isn't there.
 */
export function fuzzyMatch(query: string, text: string): Match | null {
  const lower = text.toLowerCase();
  const wanted = query.toLowerCase().replace(/\s+/g, " ").trim();
  if (wanted === "") return { matched: [], score: 0 };
  const phrase = lower.indexOf(wanted);
  if (phrase !== -1) {
    const matched = Array.from({ length: wanted.length }, (_, i) => phrase + i).filter((i) =>
      /\S/.test(text[i] ?? ""),
    );
    return {
      matched,
      score: 1000 + (isWordStart(lower, phrase) ? 100 : 0) - phrase - lower.length * 0.01,
    };
  }
  const letters = [...wanted.replace(/ /g, "")];
  const matched: number[] = [];
  let score = 0;
  let from = 0;
  for (const letter of letters) {
    // The letter at the start of a word if there's one ahead, as people type initials; else the next.
    let at = -1;
    for (let i = from; i < lower.length; i++) {
      if (lower[i] !== letter) continue;
      if (at === -1) at = i;
      if (i === from || isWordStart(lower, i)) {
        at = i;
        break;
      }
    }
    if (at === -1) return null;
    const previous = matched[matched.length - 1];
    if (previous !== undefined && at === previous + 1) score += 8;
    if (isWordStart(lower, at)) score += 6;
    score -= (at - from) * 0.5;
    matched.push(at);
    from = at + 1;
  }
  return { matched, score: score - lower.length * 0.01 };
}

const words = (text: string) => [...text.toLowerCase().matchAll(WORD)].map((match) => match[0]);

export function searchCards(decks: readonly Deck[], query: string): CardResult[] {
  const wanted = words(query);
  if (wanted.length === 0) return [];
  const results: CardResult[] = [];
  for (const card of decks.flatMap((deck) => deck.cards)) {
    const title = shownTitle(card.title, DEFAULT_TITLE_CASE);
    const deck = cardDeckName(card.path);
    const inTitle = fuzzyMatch(query, title);
    if (inTitle) {
      results.push({ card, title, deck, ...inTitle });
      continue;
    }
    // Every word of the query starting a word of the description: below any title match.
    const text = words(card.description ?? "");
    if (wanted.every((word) => text.some((candidate) => candidate.startsWith(word)))) {
      results.push({ card, title, deck, matched: [], score: -1000 });
    }
  }
  return results.sort((a, b) => b.score - a.score).slice(0, CARD_RESULTS);
}

/** Decks by name; with nothing typed, the first decks. */
export function searchDecks(decks: readonly Deck[], query: string): DeckResult[] {
  if (query.trim() === "")
    return decks.slice(0, DECK_RESULTS).map((deck) => ({ deck, matched: [], score: 0 }));
  return decks
    .flatMap((deck) => {
      const match = fuzzyMatch(query, deck.name);
      return match ? [{ deck, ...match }] : [];
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, DECK_RESULTS);
}

/** The recently opened cards that still exist, newest first. */
export function recentResults(
  decks: readonly Deck[],
  paths: readonly string[],
  count: number,
): CardResult[] {
  const cards = new Map(
    decks.flatMap((deck) => deck.cards.map((card) => [card.path, card] as const)),
  );
  return paths
    .flatMap((path) => {
      const card = cards.get(path);
      return card
        ? [
            {
              card,
              title: shownTitle(card.title, DEFAULT_TITLE_CASE),
              deck: cardDeckName(card.path),
              matched: [],
              score: 0,
            },
          ]
        : [];
    })
    .slice(0, count);
}
