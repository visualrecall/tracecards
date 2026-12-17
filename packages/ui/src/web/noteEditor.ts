import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { HighlightStyle, syntaxHighlighting, syntaxTree } from "@codemirror/language";
import { Annotation, EditorState, type Extension, type Range } from "@codemirror/state";
import {
  Decoration,
  type DecorationSet,
  EditorView,
  keymap,
  placeholder,
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
} from "@codemirror/view";
import { tags } from "@lezer/highlight";

/** The card note's editor: the note's markdown as typed, shown as it reads. Markers such as `#`,
    `**` and backticks are hidden unless the cursor is in what they mark, and a bullet list's `-`
    shows as a bullet, so the text is saved exactly as written and still shows headings, bold,
    code and lists. Numbered lists, links and quotes keep their markers. Read-only, it's the same view, without a cursor. */
export interface NoteEditor {
  element: HTMLElement;
  text(): string;
  /** Puts in text from elsewhere, keeping the cursor where it was as far as the text allows. It
      doesn't count as typing: `onType` isn't called for it. */
  setText(text: string): void;
  focus(): void;
}

/** Marks a change that came from elsewhere, not from the person typing. */
const fromElsewhere = Annotation.define<boolean>();

export function noteEditor(options: {
  text: string;
  /** What shows while the note is empty, if anything. */
  placeholder?: string;
  readOnly?: boolean;
  onType?: () => void;
}): NoteEditor {
  const extensions: Extension[] = [
    markdown({ base: markdownLanguage }),
    syntaxHighlighting(highlight),
    livePreview,
    EditorView.lineWrapping,
    // Through CodeMirror, which sets the editor's classes itself and drops any added otherwise.
    EditorView.editorAttributes.of({ class: "tracecards-note-editor" }),
    EditorView.contentAttributes.of({ "aria-label": "Note" }),
  ];
  if (options.placeholder) extensions.push(placeholder(options.placeholder));
  if (options.readOnly) {
    extensions.push(EditorState.readOnly.of(true), EditorView.editable.of(false));
  } else {
    extensions.push(
      history(),
      keymap.of([...defaultKeymap, ...historyKeymap]),
      EditorView.updateListener.of((update) => {
        const typed = update.transactions.some(
          (tr) => tr.docChanged && !tr.annotation(fromElsewhere),
        );
        if (typed) options.onType?.();
      }),
    );
  }
  const view = new EditorView({ doc: options.text, extensions });
  return {
    element: view.dom,
    text: () => view.state.doc.toString(),
    setText(text) {
      const { anchor, head } = view.state.selection.main;
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: text },
        selection: { anchor: Math.min(anchor, text.length), head: Math.min(head, text.length) },
        annotations: [fromElsewhere.of(true)],
      });
    },
    focus: () => view.focus(),
  };
}

/** Colours for what keeps its markers: links, quotes, and the markers themselves (list marks
    among them) when shown. Sizes and weights come from `livePreview`'s classes, in web.css. */
const highlight = HighlightStyle.define([
  { tag: tags.link, class: "tracecards-md-link" },
  { tag: tags.url, class: "tracecards-md-url" },
  { tag: tags.quote, class: "tracecards-md-quote" },
  { tag: tags.processingInstruction, class: "tracecards-md-mark" },
  { tag: tags.monospace, class: "tracecards-md-code" },
]);

const HEADINGS: Record<string, string> = {
  ATXHeading1: "tracecards-md-h1",
  ATXHeading2: "tracecards-md-h2",
  ATXHeading3: "tracecards-md-h3",
  ATXHeading4: "tracecards-md-h4",
  ATXHeading5: "tracecards-md-h5",
  ATXHeading6: "tracecards-md-h6",
};
/** Inline styles, each with the marker nodes it hides. */
const INLINE: Record<string, { className: string; mark: string }> = {
  StrongEmphasis: { className: "tracecards-md-strong", mark: "EmphasisMark" },
  Emphasis: { className: "tracecards-md-em", mark: "EmphasisMark" },
  InlineCode: { className: "tracecards-md-code", mark: "CodeMark" },
  Strikethrough: { className: "tracecards-md-strike", mark: "StrikethroughMark" },
};
const hidden = Decoration.replace({});

class Bullet extends WidgetType {
  toDOM() {
    const element = document.createElement("span");
    element.className = "tracecards-md-bullet";
    element.textContent = "•";
    return element;
  }
  override eq() {
    return true;
  }
}
const bullet = Decoration.replace({ widget: new Bullet() });

function decorations(view: EditorView): DecorationSet {
  const { state } = view;
  const selection = state.selection.ranges;
  // Markers show while the cursor or selection touches what they mark, so they can be edited.
  const touched = (from: number, to: number) =>
    view.hasFocus && selection.some((range) => range.from <= to && range.to >= from);
  const found: Range<Decoration>[] = [];
  for (const { from, to } of view.visibleRanges) {
    syntaxTree(state).iterate({
      from,
      to,
      enter(node) {
        const heading = HEADINGS[node.name];
        if (heading) {
          found.push(Decoration.mark({ class: heading }).range(node.from, node.to));
          if (touched(node.from, node.to)) return;
          const mark = node.node.getChild("HeaderMark");
          if (!mark) return;
          // The marker and the space after it.
          const end = state.sliceDoc(mark.to, mark.to + 1) === " " ? mark.to + 1 : mark.to;
          if (end > mark.from) found.push(hidden.range(mark.from, end));
          return;
        }
        // A bullet list's `-`, `*` or `+` shows as a bullet, unless the cursor is right on it.
        if (node.name === "ListMark" && node.node.parent?.parent?.name === "BulletList") {
          if (!touched(node.from, node.to)) found.push(bullet.range(node.from, node.to));
          return;
        }
        const inline = INLINE[node.name];
        if (!inline || node.from === node.to) return;
        found.push(Decoration.mark({ class: inline.className }).range(node.from, node.to));
        if (touched(node.from, node.to)) return;
        for (const mark of node.node.getChildren(inline.mark))
          if (mark.to > mark.from) found.push(hidden.range(mark.from, mark.to));
      },
    });
  }
  return Decoration.set(found, true);
}

const livePreview = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = decorations(view);
    }
    update(update: ViewUpdate) {
      if (
        update.docChanged ||
        update.viewportChanged ||
        update.selectionSet ||
        update.focusChanged ||
        // A long note is parsed bit by bit, after it's shown.
        syntaxTree(update.startState) !== syntaxTree(update.state)
      )
        this.decorations = decorations(update.view);
    }
  },
  { decorations: (plugin) => plugin.decorations },
);
