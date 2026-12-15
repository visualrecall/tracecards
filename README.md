<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/wordmark-white.svg" />
    <img src="brand/wordmark-black.svg" alt="Tracecards" width="420" />
  </picture>
</p>

<h3 align="center">Picture-code your knowledge</h3>

<p align="center">
  Cards help you quickly recall and use your notes. Stored as plain Markdown.
</p>

<p align="center">
  <a href="https://github.com/visualrecall/tracecards/releases/latest"><img src="https://img.shields.io/github/v/release/visualrecall/tracecards?style=for-the-badge&labelColor=0B1B1D&color=0E9E88&label=release" alt="Latest release" /></a>
  <a href="https://community.obsidian.md/plugins/tracecards"><img src="https://img.shields.io/badge/dynamic/json?style=for-the-badge&labelColor=0B1B1D&color=0E9E88&logo=obsidian&logoColor=white&label=downloads&query=%24%5B%22tracecards%22%5D.downloads&url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json" alt="Obsidian downloads" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-0E9E88?style=for-the-badge&labelColor=0B1B1D" alt="AGPL-3.0 license" /></a>
</p>

<p align="center">
  <a href="https://community.obsidian.md/plugins/tracecards">Install</a> ·
  <a href="https://tracecards.com">Website</a> ·
  <a href="apps/obsidian/README.md">Guide</a> ·
  <a href="spec/vault-format.md">Vault format</a>
</p>

<p align="center">
  <img src=".github/assets/demo.webp" alt="Tracecards in Obsidian: a card dragged to another deck, a new card made with a picture, and cards added to a canvas." />
</p>

## Features

- **Cards with covers.** A cover image, a title, a short description and a Markdown note. Pick a cover from Pixabay's free images, generate one with your own Gemini key, or use your own image, and crop it right on the card.
- **Decks and the deck pad.** Group cards into decks, keep the ones you use on the deck pad, or see a whole deck in the grid.
- **Notes in Obsidian's own editor.** A card's note opens beside it, with your theme and plugins.
- **Bookmarks and videos.** Links and YouTube videos on a card. Videos play in the card, from the time in their link.
- **Search.** Find cards and decks by name, fuzzily.
- **Canvas.** Put cards on Obsidian Canvas, where they stay up to date.
- **Keyboard-first.** Everything works without a mouse.
- **Plain files.** A deck is a folder and a card is a Markdown file, so whatever syncs your vault syncs your cards.
- **Printing.** Print a deck at home as a PDF, or order real cards from The Game Crafter.

<p align="center">
  <img src=".github/assets/printed-cards.webp" width="240" alt="A hand holding three printed cards, each with a cover picture, a title and a few lines." />
</p>

## Installation

Tracecards needs Obsidian 1.13.2 or newer, on desktop or mobile.

- **From Obsidian:** open Settings → Community plugins → Browse, search for "Tracecards", then install and enable it.
- **Beta versions:** install [BRAT](https://github.com/TfTHacker/obsidian42-brat), choose "Add beta plugin" and enter `visualrecall/tracecards`.
- **By hand:** download `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/visualrecall/tracecards/releases/latest) into `<your vault>/.obsidian/plugins/tracecards/`, reload Obsidian and enable Tracecards in Settings → Community plugins.

## Getting started

1. Open Tracecards from the ribbon (the icon of two stacked cards) or with the "Tracecards: Open" command.
2. Tracecards keeps its cards in one folder of your vault, `Tracecards` unless you choose another in Settings → Tracecards. If the folder doesn't exist yet, the view offers to create it.
3. Create a deck with a "+" tile on the deck pad or the "+" in the Decks panel.
4. Press Cmd/Ctrl+J for a new card. The first line is its title, and Enter starts the description. Pick a cover, then press Cmd/Ctrl+Enter to save.

| Keys | |
|---|---|
| Cmd/Ctrl+J | New card |
| Cmd/Ctrl+K | Search cards |
| `#` | Search decks |
| Left and right, or h and l | Previous or next deck |
| Space, i or Enter | Select the first card |
| Arrow keys or h j k l | Move between cards |
| Enter | Open the selected card |
| Alt (Option) + arrow keys | Move the selected card |
| r | Switch between the pad view and the grid view |
| Esc | Back to the decks |

Every key, setting and gesture is in the [guide](apps/obsidian/README.md#using-it).

## How your cards are stored

A Tracecards folder holds a subfolder per deck and a Markdown file per card:

```
Tracecards/
├── Product Strategy/             ← deck
│   ├── _deck.md                  ← optional deck settings (icon, order, slot on the pad)
│   ├── Jobs To Be Done.md        ← card
│   └── Second-Order Thinking.md
├── Reading/
│   └── Thinking, Fast and Slow.md
└── attachments/
    └── jtbd-cover.webp
```

`Product Strategy/Jobs To Be Done.md`:

```markdown
---
id: 01JBQ6Z7X8Y9K2M3N4P5Q6R7S8
description: People don't buy products, they hire them to make progress.
cover: "[[jtbd-cover.webp]]"
rank: 1.5
created: 2026-10-28T12:00:00Z
bookmarks:
  - url: https://youtu.be/VIDEO_ID
    title: Talk on jobs to be done
---

The note is ordinary markdown.
```

- The card's title is its file name, and a card belongs to the deck whose folder it's in.
- Tracecards only reads its own folder and never touches your other notes.
- Fields it doesn't know are kept as they are, so you can add your own.
- The search index lives in memory, never in your vault.

Every field is described in the [vault format spec](spec/vault-format.md).

## Network use

The plugin works offline, needs no account and has no telemetry. It looks up its latest version, bookmarks load images and titles from other sites, and three optional features use services you sign up to yourself:

- **New versions:** once a day, Tracecards reads a small file about its latest release from GitHub (`https://github.com/visualrecall/tracecards/releases/latest/download/update.json`), to tell you when a new version is out, at most once every two weeks. Nothing about you or your vault is sent, and nothing is installed: updating stays with Obsidian's Community plugins. Turn it off with "Check for new versions" in Settings → Tracecards.

- **Site icons** for links in the Bookmarks tab come from Google (`https://www.google.com/s2/favicons`), which receives each link's domain, whenever the tab is shown.
- **Video thumbnails** come from YouTube (`https://i.ytimg.com`), in the Videos tab.
- **Video titles** come from YouTube's oEmbed endpoint (`https://www.youtube.com/oembed`), once, when a video is added as a bookmark.
- **Playing a video** in the Videos tab loads YouTube's player from `https://www.youtube-nocookie.com`, only when you play one. YouTube's privacy policy covers what the player does.
- **Image search**, once you've added a free Pixabay API key: the card form sends what you search for, with your key, to Pixabay (`https://pixabay.com/api/`), and loads the results' images from Pixabay. The image you pick is downloaded and saved in your vault.
- **Generated pictures**, once you've added your own Gemini API key and opened the card form's Generate tab: Tracecards sends the card's title and description, with the prompt, to Google's Gemini API (`https://generativelanguage.googleapis.com`) to get ideas for a picture, and when you press Draw, sends that idea, the style and the prompt to draw it. Google charges your account for each picture. The picture you pick is saved in your vault; the others are dropped when the form closes. Google's terms for the Gemini API cover what it does with what's sent.
- **Printing**, once you've added your own Game Crafter API key and pressed "Print…" on a deck: Tracecards sends your cards' images and your key to The Game Crafter (`https://www.thegamecrafter.com`). It creates a game and a cart in your account and opens the cart in your browser, where you add your address, choose shipping and pay. Tracecards never pays for anything and never sees your address. Before each print it deletes the unpaid carts, and their games, left by your earlier prints with Tracecards; it never touches paid orders or anything else in your account. Printing at home as a PDF uses no network.

Your Pixabay key, Gemini key and Game Crafter private key are kept in Obsidian's secret storage on your device and aren't synced. Nothing else is sent anywhere.

## Accounts, payments and files outside your vault

- **Accounts:** Tracecards needs none. Image search needs a free Pixabay account, for its API key, generated pictures need a Google account with a Gemini API key, and ordering printed cards needs an account with The Game Crafter.
- **Payments:** Tracecards is free. Generated pictures are charged by Google to your own account, a few cents each, if you make them. Printed cards are paid for at The Game Crafter, in your browser, if you order them. Printing at home as a PDF is free.
- **Files outside your vault:** on desktop, "Save PDF" writes the PDF wherever you choose in the save dialog, which can be outside your vault, so you can keep and print it from anywhere. On phones and tablets, the PDF goes in your vault, where attachments go. Tracecards reads and writes nothing else outside your vault.

## Development

You'll need Node 24 or newer.

```sh
npm install
npm run check        # lint, formatting, typecheck and tests
npm run build        # builds the plugin into apps/obsidian/dist
npm run dev          # rebuilds the plugin on every change
npm run dev-vault    # creates dev-vault/, an Obsidian vault with the plugin installed
npm run gen-vault    # adds sample cards to the dev vault
```

Open `dev-vault/` in Obsidian with "Open folder as vault", keep `npm run dev` running, and reload Obsidian ("Reload app without saving") after a rebuild.

```
apps/obsidian/    the plugin
packages/core/    the vault format, decks, cards and search, with no UI
packages/ui/      the React screens
spec/             the vault format spec and its test cases
brand/            the logo
scripts/          the dev vault scripts
```

Dependencies point one way, `apps/obsidian → packages/ui → packages/core`, and `core` imports no React, Obsidian or Node APIs, so the same core runs in Node for tests. The [plugin guide](apps/obsidian/README.md) has more on how it works, and [CONTRIBUTING.md](CONTRIBUTING.md) has the commit conventions.

## License

[AGPL-3.0](LICENSE). The [vault format](spec/vault-format.md) and its test vaults in `spec/` are under [Apache-2.0](spec/LICENSE), so any app can read and write Tracecards vaults.
