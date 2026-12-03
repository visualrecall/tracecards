/**
 * Every icon Tracecards shows, by what it stands for, so each can be changed here and nowhere
 * else. The names are Lucide's, the icon set Obsidian uses.
 */
export const ICONS = {
  /**
   * Tracecards itself: the ribbon button, the Tracecards tab and "Open in Tracecards". Not a
   * Lucide icon but the Tracecards mark, which the Obsidian plugin adds under this name.
   */
  tracecards: "tracecards",
  /**
   * A deck that hasn't chosen an icon, and the Decks panel in the sidebar. Not a Lucide icon's
   * name but one the Obsidian plugin adds, drawn as Lucide's layers or the icon its settings
   * choose instead.
   */
  deck: "tracecards-deck",

  /** The tab header's buttons that switch to the grid view and to the pad view. */
  gridView: "layout-grid",
  padView: "layout-dashboard",
  /** On phones, the tab header's buttons that switch to the lists and to one card at a time. */
  listView: "layout-list",
  cardView: "gallery-horizontal",
  /** On phones, going back from a deck's cards to the decks. */
  leaveDeck: "arrow-left",
  settings: "settings",
  search: "search",
  /** New card, new deck and new bookmark. */
  add: "plus",

  edit: "pencil",
  delete: "trash-2",
  /** "Change deck" on a card. */
  move: "folder-input",
  /** "Move to end" on a card: to the end of its deck. */
  moveToEnd: "list-end",
  /** "Detach from pad" and "Attach to pad" on a deck. */
  detach: "unlink",
  attach: "link-2",
  /** "Change icon…" on a deck. */
  changeIcon: "shapes",
  /** "Print…" on a deck. */
  print: "printer",
  /** The print dialog's tips for printing the PDF: at actual size, on both sides, and cutting. */
  actualSize: "ruler",
  bothSides: "files",
  cut: "scissors",
  /** What happens after ordering: the cart, paying on Game Crafter, and the cards sent. */
  cart: "shopping-cart",
  pay: "credit-card",
  delivery: "truck",
  /**
   * The print dialog's warnings: to look through the cards on Game Crafter before paying, and
   * that printed colours look different from the screen.
   */
  warning: "alert-triangle",
  /** The button that opens a bookmark's menu. */
  more: "more-horizontal",

  /** The card's tabs. */
  note: "sticky-note",
  bookmarks: "bookmark",
  /** Back to the card the card modal showed before following a link. */
  back: "undo-2",

  link: "link",
  video: "video",
  /** The Videos tab's player: its controls, "Back to videos" and "Up next"'s stop button. */
  play: "play",
  pause: "pause",
  skipBack: "rotate-ccw",
  skipForward: "rotate-cw",
  backToVideos: "arrow-left",
  stopVideo: "x",
  openVideo: "external-link",
  copyLink: "copy",
  /** An idea's picture prompt, to draw it with another tool. */
  copyPrompt: "copy",
  star: "star",
  unstar: "star-off",

  addCover: "image-plus",
  /** A cover dragged over the card form. */
  dropCover: "upload",
  removeCover: "x",

  /** The Pixabay image or generated picture that's the cover. */
  picked: "check",
  /** The card form's Text tab, for the title and description. */
  formText: "type",
  /** Generate, for a picture made by AI: its button, and its note when there's no key yet. */
  generate: "paintbrush",
  /** Beside the tip over the card form's text. */
  tip: "lightbulb",

  /** A setting's button that puts back its default. */
  reset: "rotate-ccw",
} as const;
