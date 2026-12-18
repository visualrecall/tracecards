import type { noteEditor as markdownEditor } from "./noteEditor";

/** A native editor for builds that opt out of Markdown preview. Both editors use the
    same save and conflict handling in the card view. */
export const noteEditor: typeof markdownEditor = (options) => {
  if (options.readOnly) return readOnlyNote(options.text, options.placeholder);
  const field = document.createElement("textarea");
  field.setAttribute("aria-label", "Note");
  field.value = options.text;
  field.readOnly = options.readOnly ?? false;
  if (options.placeholder) field.placeholder = options.placeholder;
  if (!field.readOnly && options.onType) field.addEventListener("input", options.onType);

  return {
    element: field,
    text: () => field.value,
    setText(text) {
      const { selectionStart, selectionEnd, selectionDirection, scrollTop } = field;
      field.value = text;
      field.setSelectionRange(selectionStart, selectionEnd, selectionDirection);
      field.scrollTop = scrollTop;
    },
    focus: () => field.focus({ preventScroll: true }),
  };
};

/** A note that can only be read, as text rather than a read-only text box: a text box takes the
    focus when the card opens and shows a caret, which makes it look editable. The text can still
    be selected and copied. */
function readOnlyNote(text: string, placeholder?: string): ReturnType<typeof markdownEditor> {
  const element = document.createElement("div");
  element.className = "tracecards-web-note-text";
  element.setAttribute("aria-label", "Note");
  element.setAttribute("role", "document");
  if (placeholder) element.dataset.placeholder = placeholder;
  element.textContent = text;
  return {
    element,
    text: () => element.textContent ?? "",
    setText(next) {
      element.textContent = next;
    },
    focus: () => undefined,
  };
}
