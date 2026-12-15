# Tracecards logo

The Tracecards mark is two cards, one in front of the other, with a gap cut round the front
one. In colour it sits on a teal tile: the back card ink, the front card white. Open
`index.html` in a browser to see every file at the sizes it's made for.

## Colours

| Name | Hex | Use |
| --- | --- | --- |
| Teal | `#1CC4AA` to `#199A88` | The app icon's tile, top to bottom; the one-colour mark |
| Ink | `#0B1B1D` | The app icon's back card, the wordmark's letters on light backgrounds |

## Files

- `mark-teal.svg`, `mark-white.svg`, `mark-black.svg`: the mark in one colour, the cards told
  apart by the gap.
- `mark-small-teal.svg`, `mark-small-white.svg`, `mark-small-black.svg`: the same mark, kept
  for places that name the small files; the solid cards stay clear at 16px.
- `app-icon.svg`: the app icon with rounded corners, for showing it on a page.
- `app-icon-square.svg`: the app icon square and full bleed, for app stores and home
  screens, which round the corners themselves.
- `wordmark-white.svg`, `wordmark-black.svg`, `wordmark-teal.svg`: the app icon beside
  TRACECARDS, in white, ink or teal letters. The letters are outlines of Orbitron, which is under the SIL Open Font
  License, so the files don't need the font.
- `png/`: `app-icon-1024.png` and `app-icon-512.png` for the app stores,
  `app-icon-180.png` for iOS home screens, `app-icon-192.png` for Android,
  `app-icon-black-on-white-400.png` and `app-icon-white-on-black-400.png`, the app icon
  in black and white for places that don't take colour, and `logo-black-on-white.png` and
  `logo-white-on-black.png`, the wordmark on a plain 2400×800 background for places that
  ask for a logo image.

The plugin keeps its own copy of the mark, drawn in the text colour around it, in
`apps/obsidian/src/icon.ts`.
