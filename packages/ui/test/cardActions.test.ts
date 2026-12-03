import type { Card, Deck } from "@tracecards/core";
import { describe, expect, it } from "vitest";
import { moveToEnd } from "../src/cardActions";
import type { CardUpdate, Host } from "../src/host";

const card = (title: string, rank?: number): Card => ({
  path: `Deck/${title}.md`,
  title,
  kind: "idea",
  bookmarks: [],
  ...(rank !== undefined && { rank }),
});

/** A host that only records the cards' updates. */
function recordingHost() {
  const saved: { title: string; rank: number | undefined }[] = [];
  const host = {
    updateCards: (updates: CardUpdate[]) => {
      saved.push(...updates.map(({ card, rank }) => ({ title: card.title, rank })));
      return Promise.resolve(true);
    },
  } as unknown as Host;
  return { host, saved };
}

const deckOf = (cards: Card[]): Deck => ({ name: "Deck", hasDeckFile: false, cards });

describe("moveToEnd", () => {
  it("moves the card to the end with the whole number after the last card's rank", async () => {
    const cards = [card("A", 1), card("B", 2), card("C", 3)];
    const { host, saved } = recordingHost();
    expect(await moveToEnd(host, [deckOf(cards)], cards[0] as Card)).toBe(true);
    expect(saved).toEqual([{ title: "A", rank: 4 }]);
  });

  it("ranks the unranked cards it passes, so it still sorts last", async () => {
    const cards = [card("A", 1), card("B"), card("C")];
    const { host, saved } = recordingHost();
    await moveToEnd(host, [deckOf(cards)], cards[0] as Card);
    expect(saved).toEqual([
      { title: "B", rank: 1 },
      { title: "C", rank: 2 },
      { title: "A", rank: 3 },
    ]);
  });

  it("writes nothing when the card is already last", async () => {
    const cards = [card("A", 1), card("B", 2)];
    const { host, saved } = recordingHost();
    expect(await moveToEnd(host, [deckOf(cards)], cards[1] as Card)).toBe(true);
    expect(saved).toEqual([]);
  });
});
