import type { noteEditor as markdownEditor } from "./noteEditor";

/** A native editor for builds that opt out of Markdown preview. Both editors use the
    same save and conflict handling in the card view. */
export const noteEditor: typeof markdownEditor = (options) => {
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
