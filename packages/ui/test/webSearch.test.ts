import type { Card, Deck } from "@tracecards/core";
import { describe, expect, it } from "vitest";
import { fuzzyMatch, recentResults, searchCards, searchDecks } from "../src/web/cardSearch";

const card = (deck: string, title: string, description?: string): Card => ({
  path: `${deck}/${title}.md`,
  title,
  kind: "idea",
  bookmarks: [],
  ...(description !== undefined && { description }),
});

const deck = (name: string, cards: Card[]): Deck => ({ name, cards, hasDeckFile: false });

const decks = [
  deck("Biases", [
    card("Biases", "Anchoring bias"),
    card("Biases", "Sunk cost", "We keep going because of what we spent"),
  ]),
  deck("Planning", [card("Planning", "Planning fallacy")]),
];

describe("web search", () => {
  it("finds the typed letters in order, the whole phrase first", () => {
    expect(fuzzyMatch("anc", "Anchoring bias")?.matched).toEqual([0, 1, 2]);
    expect(fuzzyMatch("ab", "Anchoring bias")?.matched).toEqual([0, 10]);
    expect(fuzzyMatch("xyz", "Anchoring bias")).toBeNull();
  });

  it("finds cards by title, and by every word of their description below the titles", () => {
    expect(searchCards(decks, "plan").map((result) => result.title)).toEqual(["Planning Fallacy"]);
    expect(searchCards(decks, "spent keep").map((result) => [result.title, result.deck])).toEqual([
      ["Sunk Cost", "Biases"],
    ]);
  });

  it("finds decks by name, and lists them with nothing typed", () => {
    expect(searchDecks(decks, "pl").map((result) => result.deck.name)).toEqual(["Planning"]);
    expect(searchDecks(decks, "")).toHaveLength(2);
  });

  it("lists the recent cards that still exist, newest first", () => {
    const recent = recentResults(
      decks,
      ["Planning/Planning fallacy.md", "Gone/Old.md", "Biases/Sunk cost.md"],
      4,
    );
    expect(recent.map((result) => result.card.path)).toEqual([
      "Planning/Planning fallacy.md",
      "Biases/Sunk cost.md",
    ]);
  });
});
