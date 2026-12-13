# Vault format

- **Version:** 1
- **Implemented by:** `packages/core` (TypeScript)
- **License:** © 2026 VisualRecall, under the [Apache License 2.0](LICENSE), like everything in `spec/`, so any app can read and write Tracecards vaults. The rest of the repo is AGPL-3.0.

Every implementation must read and write the format described here and pass the cases in [`fixtures/`](fixtures/). To change the format: update this file, add or update a fixture, then update the implementations.

## Vault root

A vault is a folder used only by Tracecards. It can stand alone or sit inside an Obsidian vault (for example `MyVault/Tracecards/`). Inside an Obsidian vault, notes outside this folder are never read, so an existing note becomes a card only when it's moved in. Paths below are relative to the vault root.

The vault is self-contained: everything a card refers to, including cover images, lives inside it. The phone apps and sync only see this folder.

Implementations ignore:

- any file or folder whose name starts with `.` (for example `.obsidian/`, `.trash/`, `.git/`)
- the attachments folder (see [Attachments](#attachments))

`.tracecards/` is the one hidden folder they read, only for what this file says it holds (see [Not stored in the vault](#not-stored-in-the-vault)), never as decks or cards.

## Decks

Each folder directly under the root is a deck. The folder name is the deck name. Files directly in the root aren't cards.

Folders inside a deck aren't decks of their own. The cards in them belong to the deck, so `Books/Psychology/Thinking, Fast and Slow.md` is in the `Books` deck. Implementations never create nested folders; new cards go directly into the deck folder.

A deck may contain a `_deck.md` file. Its frontmatter holds the deck's metadata and its body is the deck description.

| Field | Type | Meaning |
|---|---|---|
| `icon` | string | [Lucide](https://lucide.dev) icon name, e.g. `book-open` |
| `cover` | string (wikilink) | A card in this deck whose cover image is used as the deck cover, e.g. `"[[Jobs To Be Done]]"` |
| `rank` | number | Position among decks, ascending |
| `pad` | integer, 1–8 | The deck's slot on the deck pad, counted row by row from the top left, when the deck is on it. Decks that aren't stay decks, with all their cards; apps list them elsewhere (the deck list, search) and let the user attach them. Any other value means not on the pad |

Decks without `rank` sort after ranked decks, by name. Implementations create `_deck.md` only when they first set one of these fields, for example when the user moves the deck or chooses its icon. A new deck is just a folder.

**The deck pad** has eight slots in two rows of four, and a deck is on it only when the user has put it there, in the slot its `pad` names. Slots without a deck stay empty where they are: detaching a deck removes its `pad` and moves no other deck. An empty slot offers to attach a deck there or create one there; attaching a deck some other way puts it in the first empty slot. Moving a deck to another slot slides the decks between along by one, and writes `pad` only for the decks whose slot changed. `rank` orders the deck list and plays no part in the pad. When two decks name the same slot, as after a sync conflict, the first in deck order keeps it and the other goes in the first empty slot, or is off the pad when there's none; the next move on the pad writes where it is.

## Cards

Every `.md` file inside a deck folder, at any depth, other than `_deck.md`, is a card.

- **Title** is the file name without `.md`. Renaming the file in Tracecards, Obsidian or a file manager renames the card. As in Obsidian, titles can't contain characters that are invalid in file names or that break links: `* " \ / < > : | ? # ^ [ ]`. When the user types a card or deck title, implementations trim surrounding spaces and reject a title that is empty, contains one of those characters, or starts with `.` (it would be ignored). A card can't be called `_deck` and a deck can't be called `attachments`, in any letter case.
- **Note** is the markdown body after the frontmatter: CommonMark with GitHub-flavored extensions and Obsidian wikilinks.
- **Fields** live in YAML frontmatter. All of them are optional, so a plain markdown file with no frontmatter is a valid card.

| Field | Type | Meaning |
|---|---|---|
| `id` | string (ULID) | Stable identity that survives renames and moves. See [Ids](#ids). |
| `kind` | string | `idea` (default). Other values are reserved for later card kinds such as `skill`. Unknown kinds are shown as `idea`. |
| `description` | string | Short text on the card face |
| `cover` | string (wikilink) | Cover image, e.g. `"[[jtbd-cover.webp]]"`. A plain path is accepted too, and so is an unquoted `[[jtbd-cover.webp]]`, which YAML reads as a nested list. |
| `cover-crop` | list of 4 numbers | Visible part of the cover as `[x, y, width, height]`, each a fraction of the image size from 0 to 1. Missing means the whole image. A crop that doesn't fit inside the image is ignored. |
| `rank` | number | Position within the deck, ascending. A moved card gets a value between its new neighbours, so a reorder writes only one file. See [Order](#order). |
| `created` | string (ISO 8601) | Creation time, as a date and time (`2026-10-28T12:00:00Z`, optionally with an offset instead of `Z`) or a date (`2026-10-28`). Stored because file timestamps aren't reliable after syncing or copying. |
| `bookmarks` | list | Links attached to the card (see below) |

Each bookmark:

| Field | Type | Meaning |
|---|---|---|
| `url` | string | Required |
| `title` | string | Display name. Missing means a name is made from the URL: the last part of its path, with `-` and `_` as spaces, or its host without `www.` when the path has none. A video without a title is shown as "YouTube video". |
| `primary` | boolean | The bookmark featured on the card face. At most one per card; if several are marked, the first counts. |

Bookmarks without a `url` are ignored. Apps open a bookmark only when its URL is `http` or `https`: a vault can come from someone else, and other schemes, such as `file:`, can start programs. Others are still shown and kept.

A bookmark is a video when its URL is a YouTube URL: `youtu.be/ID`, `youtube.com/watch?v=ID` (also with `www.`, `m.` or `music.`), `youtube.com/shorts/ID`, `youtube.com/embed/ID`, `youtube.com/live/ID` or `youtube-nocookie.com/embed/ID`, over `http` or `https`, where `ID` is 11 letters, digits, `-` or `_`. Thumbnails are cached by the app, not stored in the vault.

Obsidian's Properties panel can't edit lists of objects, so in Obsidian, bookmarks are edited in source mode or through the Tracecards plugin.

Values of the wrong type, such as a `rank` that isn't a number, are ignored, and so is frontmatter that isn't valid YAML. The file itself is left as it is.

### Showing a cover

A card face shows its cover in a 3:2 frame. `cover-crop` can have any shape: the crop editor makes crops in the shape of the frame it edits, which for a card face is 3:2. When the crop (or the whole image, if there's no crop) has a different shape from the frame it's shown in, for example because it was written by hand or the frame is another shape, it is scaled to fill the frame and its overflowing sides are trimmed equally, like CSS `object-fit: cover`. The image is never stretched.

A card without a cover, or whose cover image can't be found, shows a placeholder. Apps don't stand anything in for it, such as a video bookmark's thumbnail: a thumbnail becomes the cover only when the user picks it, and is then saved like any other cover. YouTube's 480 × 360 thumbnail (`https://i.ytimg.com/vi/ID/hqdefault.jpg`) has the 16:9 picture between black bars, so it starts with the crop `[0, 0.125, 1, 0.75]`.

### Setting a cover

- **The image is saved in `attachments/`,** named after the card's title and the local date and time it's saved, to the second (`Jobs To Be Done 20261118-140312.webp`). Two devices that save a cover before they sync, for the same card or for two cards with the same title, then don't pick the same name: if they did, a sync tool would rename one of the files, and one card would show the other's image. When a file of that name, ignoring letter case, is already anywhere in the vault (or, inside an Obsidian vault, anywhere in that vault), ` 1`, ` 2` and so on are added (`Jobs To Be Done 20261118-140312 1.webp`), so the bare name in the link is unambiguous. Images saved earlier, named after the title alone, keep working, since a cover is found by its link, whatever its name.
- **New images are made smaller and stripped:** scaled to fit within 1600 × 1600 pixels (never enlarged), turned upright from the photo's orientation, with metadata such as location removed, and saved as WebP at quality 0.82, or as JPEG at the same quality where WebP can't be written. GIF and SVG images are saved as they are.
- **`cover`** is then `"[[<file name>]]"`, written to the card together with `cover-crop`, after the image is saved.
- **`cover-crop`** is written only when the user moves or zooms the image, with up to four decimal places. A new image that wasn't moved or zoomed has no `cover-crop`, so it's shown whole, trimmed to fit as above.
- **Removing a cover** removes `cover` and `cover-crop`.
- **The old image**, when a cover is replaced or removed, is moved to the trash if it's in `attachments/` and nothing else links to it: no other card or note, no [waiting version](#waiting-versions), and nothing else in the card. Images outside `attachments/` are never moved.

### Order

Cards in a deck are shown by `rank`, then by `created`, then by title, with missing values last. So cards without a `rank` come after ranked cards, oldest first. Titles, like deck names, compare in natural order: numbers by value (`Card 2` before `Card 10`) and letters regardless of case. Cards that are still tied are ordered by path.

### Reordering

When the user moves a card or deck, it gets a `rank` that puts it between its new neighbours, so a move usually writes one file. Decks follow the same rules.

- **Between two ranked neighbours:** the number with the fewest decimals that lies between their ranks, nearest to their midpoint. Between 1 and 2 that's 1.5; between 1 and 1.5 it's 1.3.
- **At the start:** the whole number below the next rank. **After the last ranked item:** the whole number above its rank. **When nothing is ranked yet:** 1.
- Items without a rank sort after ranked ones, so **unranked items that end up before the moved one** get ranks too, counting up from the rank before them.
- **When no number with at most 8 decimals fits,** for example between two items with the same rank, the items up to the last ranked one are renumbered 1, 2, 3…, and only those whose rank changes are written.

### Adding cards

- **A new card** is a file `<title>.md` directly in its deck's folder. It's written with an `id`, a `created` time (now, in UTC, to the second), its `description` and cover if it has them (see [Setting a cover](#setting-a-cover)), a `rank` as below, and its bookmarks if it has them, the first one marked `primary` (see [Changing bookmarks](#changing-bookmarks) for how each is read and named).
- **A moved card** goes directly into the other deck's folder, from any depth in its old deck, keeping its file name and fields. Only its `rank` changes, as below.
- **A new or moved card goes at the start of the deck,** and so does a card dropped on its own deck: it gets the whole number below the first card's `rank`, or 1 when no card in the deck is ranked, so only that card is written. In an empty deck it has no `rank` (a moved card's is removed).
- **Titles are unique within a deck,** ignoring letter case: implementations don't create, rename or move a card into a deck that has another card with the same title at any depth. Otherwise two cards in a deck could look the same, and on macOS and Windows, which ignore case in file names, couldn't share a folder.

### Changing bookmarks

- **A new bookmark goes at the end** of `bookmarks`, with its `url` and, when it has one, its `title`. The URL is kept as the user entered it, trimmed, with `https://` added when it has no scheme, so parameters such as a video's `t` stay. Only `http` and `https` URLs are accepted, with a host that has a dot in it or is `localhost`.
- **A new video gets its title from YouTube,** from its oEmbed endpoint (`https://www.youtube.com/oembed?format=json&url=…`), when the app can reach it within a few seconds. Otherwise it's added without a title.
- **No bookmark is added twice:** two URLs are the same bookmark when they're the same YouTube video, or when they differ only in their scheme, a leading `www.`, letter case in the host, or a final `/` on the path.
- **Editing** sets `url` and `title` (an empty title removes the field) and keeps the bookmark's other fields and its place in the list.
- **Marking a bookmark primary** removes `primary` from the others. Unmarking it, or removing the primary bookmark, leaves the card with none.
- **Removing the last bookmark** removes the `bookmarks` field.
- **A bookmark is found by its URL,** trimmed. When several have the same one, which only happens when they're written by hand, the first is changed.

### Example

`Product Strategy/Jobs To Be Done.md`:

```markdown
---
id: 01JBQ6Z7X8Y9K2M3N4P5Q6R7S8
kind: idea
description: People don't buy products, they hire them to make progress.
cover: "[[jtbd-cover.webp]]"
cover-crop: [0.1, 0, 0.8, 1]
rank: 1.5
created: 2026-10-28T12:00:00Z
bookmarks:
  - url: https://youtu.be/VIDEO_ID
    title: Talk on jobs to be done
    primary: true
---

The note is ordinary markdown, with [[wikilinks]] to other cards.
```

### Video timestamps

In a note, a markdown link to a YouTube URL with a `t` parameter in seconds is a timestamp:

```markdown
[the key point](https://youtu.be/VIDEO_ID?t=95)
```

When the video is one of the card's bookmarks, Tracecards shows the link as a chip that jumps the player to that time. Any other markdown viewer shows a normal link that opens the video at that time.

### Ids

- An implementation writes an `id` when it creates a card, or when it's already saving that card's frontmatter for another reason. It never writes a file just to add an `id`.
- A card without an `id` is valid, and its path is its identity.
- Copying a card file also copies its `id`. When two cards share an `id`, the card whose path sorts first keeps it, and the other card gets a new `id` the next time an implementation writes it. Paths are relative to the vault root and compared as UTF-16 code units.

## Attachments

Images live in `attachments/` at the vault root. This holds even when the vault sits inside an Obsidian vault whose attachment folder is set elsewhere, because the vault has to stay self-contained. An image that Obsidian saves outside the vault (for example, one pasted into a note) still shows in Obsidian but not in the phone apps.

Wikilinks to them are resolved the way Obsidian resolves them: a bare file name (`[[jtbd-cover.webp]]`) matches the file with that name anywhere in the vault, and a path (`[[attachments/jtbd-cover.webp]]`) is used when the name alone is ambiguous.

## Links outside the vault

A card can link to things outside the vault: a wikilink to a note elsewhere in the surrounding Obsidian vault, a cover image kept outside the vault, or a web link, for example to a page in a team wiki. Only what's inside the vault is sure to work everywhere; what's outside works where the app can reach it.

- **Implementations never change or remove a link they can't resolve.** When they write the card for another reason, the link stays exactly as it was, so a card edited on a phone still has its link when it's opened in Obsidian again.
- **What can't be resolved shows as unavailable, not as an error:** a wikilink as plain text, a cover that can't be found as a card without a cover.
- **Wikilinks are resolved inside the vault.** Inside an Obsidian vault, Obsidian resolves them across the whole vault, so a name that matches both a card and a note outside the vault can lead to different places in Obsidian and in other apps. Giving them different names avoids it.
- **Web links** (`http:` and `https:`) open in the browser, or in the app they belong to when the implementation runs inside it.

## Sharing a deck

Exporting a deck makes a small vault of its own, as a folder or a zip archive of one:

- the deck's folder, with its `_deck.md` and every card, sub-folders included, all copied unchanged;
- `attachments/`, with each image inside the vault that those cards or the `_deck.md` link to, and nothing else. An image used by two decks goes into the export of each.

Images outside the vault aren't included. Links to cards in other decks stay as they are and show as unavailable where the deck is imported (see [Links outside the vault](#links-outside-the-vault)).

Importing a shared deck adds its folder at the vault root, with ` 2`, ` 3` and so on added to the folder name when a deck of that name exists, ignoring letter case. Each image goes into `attachments/`:

- When a file of that name, ignoring letter case, is already in the vault with the same content, the image isn't copied, and the cards link to the file that's there.
- When the name is taken by a different file, ` 1`, ` 2` and so on are added to the image's name, as for [new covers](#setting-a-cover), and the links to it in the imported cards are changed to match. The imported cards are new files, so this rewrites nothing the user already had.

Imported cards keep their `id`. Importing the same deck twice gives cards with the same `id`, which [Ids](#ids) already handles.

## Writing rules

- Write as little as possible, because every write is a chance for a sync conflict. Only write a file when the user changes that card, change one file per action, and never rewrite files in bulk (for example, to fill in missing fields). Setting a cover is the exception: it writes the image, then the card, and may move the old image to the trash.
- Keep unknown frontmatter fields, with their order and values. Users and other Obsidian plugins add their own.
- When only the frontmatter changes, leave the body byte-for-byte unchanged, and the other way round.
- Write atomically: write to a temporary file whose name starts with `.` in the same folder, then rename it over the original.
- Deleting a card or deck moves it to the system trash. Where the system has none for the vault's folder, as on iPhone and iPad, it moves to `.trash/` at the vault root instead, as Obsidian's own trash does: under its own name, or with ` 2`, ` 3` and so on added when that name is taken there. Implementations never delete files permanently, apart from waiting versions once their conflict is resolved (see [Resolving a conflict](#resolving-a-conflict)).
- New files are UTF-8 without a BOM, with LF line endings. Edited files keep their existing line endings.

## Not stored in the vault

The search index, thumbnail cache, sync state (what each device has already downloaded), and window and UI state live in the app's data folder on each platform, keyed by the vault's path. A constantly changing cache inside the vault would trigger syncs all the time, and each device builds its own anyway.

`.tracecards/` at the vault root holds what has to sync with the vault but isn't a deck or a card: [waiting versions](#waiting-versions) in `.tracecards/versions/`, and later the format version (see [Versions and upgrades](#versions-and-upgrades)). Small, sync-safe settings could go there too if they're ever needed.

## Conflicts

A conflict is two devices changing the same file before either has the other's change, most often because one of them was offline or shut right after an edit. Tracecards never runs a sync server of its own, so the sync tool settles it first: most keep one version as the file, and keep the other out of sight or as a copy beside it.

Implementations don't merge versions, and don't let one quietly win when they differ in what the person wrote. The version the sync tool kept stays the file, and each other version waits, as a waiting version, until the person chooses.

### Waiting versions

- **A waiting version** is a JSON file in `.tracecards/versions/`:

  ```json
  {
    "file": "Product Strategy/Jobs To Be Done.md",
    "id": "01JBQ6Z7X8Y9K2M3N4P5Q6R7S8",
    "saved": "2026-11-18T14:03:12Z",
    "device": "MacBook Air",
    "text": "---\nid: 01JBQ6Z7X8Y9K2M3N4P5Q6R7S8\nrank: 2\n---\n\nThe note as it was on that device.\n"
  }
  ```

  `file` is the path of the card or `_deck.md` it's a version of, as it was when the conflict was noticed, and `text` the version's whole content. `id` is the card's `id`, when it has one. `saved`, when the version was saved, in UTC, and `device`, the name of the device that saved it, are there when the sync tool says.
- **Its name** is the card's title, or the deck's name for a `_deck.md`, and `saved` (or, without it, the time the conflict was noticed) in UTC, to the second: `Jobs To Be Done 20261118-140312.json`. When a file of that name, ignoring letter case, holds a different version, ` 1`, ` 2` and so on are added. When it holds the same version, nothing is written, since that version is already waiting. So two devices that notice the same conflict usually write it once.
- **It belongs to** the card with its `id` (the card that keeps the `id`, when several share it; see [Ids](#ids)), or else to the card or `_deck.md` at its `file` path. A waiting version that belongs to no file is left as it is.
- **Two waiting versions are the same version** when they belong to the same file and have the same `text`.
- **It's only created and removed,** never changed, and it's written like any new file (see [Writing rules](#writing-rules)).

Where waiting versions come from depends on the sync tool:

- **Versions kept out of sight,** as iCloud Drive keeps them: the implementation copies each one into `.tracecards/versions/`, then has the sync tool remove it.
- **An upload refused** because the file changed after it was read, as Dropbox's API can refuse one: the refused version waits.
- **A revision an upload replaced,** found in the file's revisions after the upload, as with Google Drive: that revision waits.
- **Copies beside the file,** such as `Card (conflicted copy).md` or `Card.sync-conflict-….md`, are ordinary cards in version 1. A copy keeps the original's `id`, so a later version can turn it into a waiting version of the original.

### Parts of a file

The file and its waiting versions are compared part by part, by value: fields as YAML values, so quoting, field order and line endings don't count, and the note as text, without a BOM and with LF line endings.

| Part | What it holds |
|---|---|
| `cover` | `cover` and `cover-crop` |
| `description` | `description` |
| `note` | the note, or for a `_deck.md` the deck's description |
| `bookmarks` | `bookmarks` |
| `icon` | `icon` |
| `properties` | every other field, such as `kind`, and the fields users and other plugins add |

`id`, `created`, `rank` and `pad` aren't parts. They're the file's identity and its place, and the file keeps its own.

When the frontmatter of the file or of a waiting version isn't valid YAML, they're compared as whole texts instead, without a BOM and with LF line endings, and the only part is `file`.

### Resolving a conflict

- **When no part differs,** as when two devices only moved a card or reordered a deck, the file stays as it is and the waiting version is removed, without asking and without writing the file. So two devices doing this at once can't make a new conflict.
- **Otherwise the person chooses.** Implementations show that the card or deck has another version. The person picks each part that differs from the file or from one of its waiting versions, and the implementation writes the file with those parts, by the writing rules: it keeps the file's own `id`, `created`, `rank` and `pad`, changes only the fields that change, and leaves the note byte for byte when it's the file's own. Nothing is written when every part picked is the file's own. Then all of the file's waiting versions are removed.
- **A removed waiting version is deleted,** not moved to the trash: what it held is either in the file now or was turned down.
- **Images:** an image linked from a waiting version counts as linked (see [Setting a cover](#setting-a-cover)). Removing a waiting version moves no image to the trash.

## Versions and upgrades

Devices that share a vault update at different times, and people skip releases, so a vault written by one version of an implementation is read by older and newer ones too. Every change to the format has to work both ways:

- **Adding** an optional field or file needs no new version. Older implementations ignore it and keep it, as they keep every unknown field.
- **Changing** what a field means or how it's stored is done by adding a new field and reading the old one when the new one is missing, never by giving an existing field a new meaning. Implementations write the new form only to files they're writing anyway, never to every file at once. The old field stays readable for as long as older implementations may be in use.
- **A change that can't be made this way**, such as a new folder layout, needs a new format version. `.tracecards/format.json` will record it, and an implementation that finds a version newer than its own leaves the vault unchanged. Releases have to know that rule well before the first such change, and the upgrade itself is one the user starts, which can be run again if it stops partway.
- The cases in [`fixtures/`](fixtures/) stay when the format changes, so implementations keep reading vaults written by older versions.
