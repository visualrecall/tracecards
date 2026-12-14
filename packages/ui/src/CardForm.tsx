import type { Card } from "@tracecards/core";
import {
  type KeyboardEvent,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { CardFace } from "./CardFace";
import { CardWords } from "./CardWords";
import { cardTitleProblem, MAX_DESCRIPTION, MAX_TITLE } from "./cardActions";
import { CoverInput } from "./CoverInput";
import { EditableText } from "./EditableFace";
import { type CardFormRequest, useHost } from "./host";
import { Icon } from "./Icon";
import { ICONS } from "./icons";
import { type PictureSource, PicturePicker } from "./PicturePicker";
import { shownTitle } from "./titleCase";
import { useCoverDraft } from "./useCoverDraft";

/**
 * The event an app sends the form, with "text", "pixabay" or "generate" as its detail, for Cmd or
 * Ctrl+T, +I and +G when it keeps those keys from reaching the form.
 */
export const PICTURE_SOURCE_EVENT = "tracecards-picture-source";

interface CardFormProps {
  request: CardFormRequest;
  /** Called with whether the form holds changes that haven't been saved. */
  onDirtyChange: (dirty: boolean) => void;
  /** Called once the form has been saved, to close it. */
  onSaved: () => void;
  /**
   * Whether the title and description are edited on the card itself, with no Text tab: for a
   * phone, where the Text tab's fields and the card would stack one over the other. The card
   * comes first then, and Image and Generate open under it, and close when chosen again.
   */
  textOnCard?: boolean;
}

/** The card form's tabs: the text, or one of the ways to a picture. */
type FormTab = "text" | PictureSource;

/** The keys that, with Cmd or Ctrl, go to each tab: the first letter of its name. */
const TAB_KEYS: Readonly<Record<string, FormTab>> = { t: "text", i: "pixabay", g: "generate" };

/**
 * The card form, for a new card or for editing one. Three tabs under the form's title share the
 * left side: Text, the title and description written as one text whose first line is the title;
 * Image, a search of Pixabay's free images, named for what it gives rather
 * than whose service it is; and Generate. On a picture's tab the title and description are edited on the card
 * itself, where a click edits them in place, and each picker stays as it was while another tab
 * shows. On the right is the card as it will look, with its cover set right there, the deck to
 * save a new card to, and Save. Save or Cmd or Ctrl+Enter anywhere saves. Only the title is
 * required.
 */
export function CardForm({ request, onDirtyChange, onSaved, textOnCard = false }: CardFormProps) {
  const host = useHost();
  const findsPictures = host.findsPictures !== false;
  const { card, decks } = request;
  // A new card starts with the draft's text, as if it had been typed.
  const draft = card ? undefined : request.draft;
  const startTitle = card?.title ?? draft?.title ?? "";
  const startDescription = card?.description ?? draft?.description ?? "";
  const [title, setTitle] = useState(startTitle);
  const [description, setDescription] = useState(startDescription);
  const [deckName, setDeckName] = useState(request.deck.name);
  const cover = useCoverDraft(card, draft?.cover);
  const [problem, setProblem] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<FormTab>("text");
  // The last picture tab chosen, whose picker stays as it was while the text shows.
  const [picker, setPicker] = useState<PictureSource | null>(null);
  // Counts the times Generate is chosen, so it can get ideas and take the keys.
  const [generateRequest, setGenerateRequest] = useState(0);
  // Whether the keys go to Pixabay's search, or to the title, once it's shown. A tab is shown
  // after its key has been handled, and later still when an app sends the key as an event, so the
  // focus moves once the tab is there.
  const focusSearch = useRef(false);
  const focusTitle = useRef(false);
  const titleField = useRef<HTMLTextAreaElement>(null);
  const searchField = useRef<HTMLInputElement>(null);
  const form = useRef<HTMLDivElement>(null);
  const steps = useRef<HTMLDivElement>(null);
  const side = useRef<HTMLDivElement>(null);
  const id = useId();

  const deck = decks.find((candidate) => candidate.name === deckName) ?? request.deck;
  const dirty = title !== startTitle || description !== startDescription || cover.changed;
  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange]);

  // The cursor after the title, which is what editing usually changes.
  const toTitle = () => {
    const field = titleField.current;
    if (!field) return;
    field.focus({ preventScroll: true });
    field.setSelectionRange(field.value.length, field.value.length);
  };

  // The title has the focus as the modal opens.
  useLayoutEffect(toTitle, []);

  // On the Text tab, the fields move down so the title's text is on the card's title line, under
  // its cover: how far depends on the card's size and the tabs above, so it's measured, and again
  // whenever the form changes size. The styles use it only while the card is beside the fields.
  useLayoutEffect(() => {
    const stepsElement = steps.current;
    const cardText = side.current?.querySelector<HTMLElement>(".tracecards-card-text");
    const title = titleField.current;
    const field = stepsElement?.querySelector<HTMLElement>(".tracecards-card-words-field");
    if (!stepsElement || !cardText || !title || !field) return;
    const align = () => {
      const view = stepsElement.ownerDocument.defaultView;
      if (!view) return;
      const top = (element: HTMLElement) =>
        element.getBoundingClientRect().top + parseFloat(view.getComputedStyle(element).paddingTop);
      // From where the field would be without the offset it has now.
      const applied = parseFloat(view.getComputedStyle(field).marginTop) || 0;
      const offset = Math.max(0, applied + top(cardText) - top(title));
      stepsElement.style.setProperty("--tracecards-words-offset", `${Math.round(offset)}px`);
    };
    align();
    const observer = new ResizeObserver(align);
    if (form.current) observer.observe(form.current);
    return () => observer.disconnect();
  }, [tab, textOnCard]);

  useEffect(() => {
    if (tab === "pixabay" && focusSearch.current) {
      focusSearch.current = false;
      searchField.current?.focus({ preventScroll: true });
    } else if (tab === "text" && focusTitle.current) {
      focusTitle.current = false;
      toTitle();
    }
  }, [tab]);

  // Choosing a tab puts the keys in it: the title, Pixabay's search, or Generate's first Draw.
  const choose = (chosen: FormTab) => {
    if (chosen !== "text" && !findsPictures) return;
    // With the text on the card, a picture's tab chosen again closes, leaving the card.
    if (textOnCard && chosen === tab) chosen = "text";
    if (chosen === "text") {
      if (tab === "text") toTitle();
      else focusTitle.current = true;
    } else if (chosen === "generate") setGenerateRequest((count) => count + 1);
    else if (tab === "pixabay") searchField.current?.focus({ preventScroll: true });
    else focusSearch.current = true;
    setTab(chosen);
    if (chosen !== "text") setPicker(chosen);
  };

  const tabs: readonly { value: FormTab; icon: string; label: string; key?: string }[] = [
    ...(textOnCard
      ? []
      : [{ value: "text" as const, icon: ICONS.formText, label: "Text", key: "T" }]),
    ...(findsPictures
      ? [
          { value: "pixabay" as const, icon: ICONS.search, label: "Image", key: "I" },
          { value: "generate" as const, icon: ICONS.generate, label: "Generate", key: "G" },
        ]
      : []),
  ];
  // The text on the card, and no picture's tab open: the first tab takes the keyboard's Tab.
  const noTab = !tabs.some((candidate) => candidate.value === tab);

  // Left and right arrows move along the tabs, as in any tab list.
  const onTabsKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const index = tabs.findIndex((candidate) => candidate.value === tab);
    const step = event.key === "ArrowRight" ? 1 : tabs.length - 1;
    const next = tabs[(index + step) % tabs.length]!.value;
    setTab(next);
    if (next !== "text") setPicker(next);
    event.currentTarget.ownerDocument.getElementById(`${id}-tab-${next}`)?.focus();
  };

  const missing = title.trim() === "" ? "Add a title to save the card." : null;

  const preview: Card = {
    path: "",
    kind: "idea",
    bookmarks: [],
    ...card,
    title: title.trim(),
    description: description.trim() || undefined,
  };

  const submit = async () => {
    if (saving || cover.preparing || missing) return;
    const found = cardTitleProblem(title, deck, card);
    setProblem(found);
    if (found) {
      // On the card, the problem shows under it; the title there is a click away.
      titleField.current?.focus();
      return;
    }
    setSaving(true);
    // A picked image is downloaded now.
    const coverEdit = await cover.edit();
    if (coverEdit === false) {
      setSaving(false);
      return;
    }
    const saved = await request.save({
      title: title.trim(),
      description: description.trim(),
      deck,
      cover: coverEdit,
    });
    setSaving(false);
    if (saved) onSaved();
  };

  // An app that keeps Cmd or Ctrl+T, +I and +G for itself sends them as this event instead.
  const onSourceEvent = useEffectEvent((event: Event) => {
    const { detail } = event as CustomEvent<unknown>;
    if (detail === "text" || detail === "pixabay" || detail === "generate") choose(detail);
  });
  useEffect(() => {
    const element = form.current;
    if (!element) return;
    const listener = (event: Event) => onSourceEvent(event);
    element.addEventListener(PICTURE_SOURCE_EVENT, listener);
    return () => element.removeEventListener(PICTURE_SOURCE_EVENT, listener);
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Handled already: Cmd or Ctrl+Enter in a text on the card keeps what's written there first,
    // and an app that keeps Cmd or Ctrl+T, +I and +G sends them as PICTURE_SOURCE_EVENT.
    if (event.defaultPrevented) return;
    // Cmd or Ctrl+T, +I and +G go to Text, Image and Generate from anywhere in the form.
    const { altKey, metaKey, ctrlKey, shiftKey, key } = event;
    const chosen = TAB_KEYS[key.toLowerCase()];
    if ((metaKey || ctrlKey) && !altKey && !shiftKey && chosen) {
      event.preventDefault();
      choose(chosen);
      return;
    }
    if (!(event.metaKey || event.ctrlKey) || event.altKey || event.nativeEvent.isComposing) return;
    if (event.key !== "Enter") return;
    event.preventDefault();
    void submit();
  };

  return (
    // An image pasted anywhere in the form becomes the cover.
    <div
      ref={form}
      className={textOnCard ? "tracecards-card-form is-text-on-card" : "tracecards-card-form"}
      onKeyDown={onKeyDown}
      onPaste={cover.onPaste}
    >
      <div className="tracecards-card-form-head">
        <h2>{card ? "Edit card" : "New card"}</h2>
      </div>
      <div className="tracecards-card-form-body">
        <div className="tracecards-card-form-pane">
          <div className="tracecards-card-form-content">
            {/* A single tab has nothing to switch to. */}
            {tabs.length > 1 && (
              <div className="tracecards-tabs" role="tablist" onKeyDown={onTabsKeyDown}>
                {tabs.map(({ value, icon, label, key }) => (
                  <button
                    key={value}
                    id={`${id}-tab-${value}`}
                    type="button"
                    role="tab"
                    className="tracecards-tab"
                    aria-selected={tab === value}
                    aria-controls={`${id}-panel`}
                    tabIndex={tab === value || (noTab && value === tabs[0]?.value) ? 0 : -1}
                    onClick={() => choose(value)}
                  >
                    <Icon name={icon} />
                    {label}
                    {key && <span className="tracecards-shortcut">{host.modKey(key)}</span>}
                  </button>
                ))}
              </div>
            )}
            <div id={`${id}-panel`} role="tabpanel" aria-labelledby={`${id}-tab-${tab}`}>
              {tab === "text" && !textOnCard && (
                <div ref={steps} className="tracecards-card-form-steps">
                  <CardWords
                    title={title}
                    description={description}
                    onTitle={(changed) => {
                      setTitle(changed);
                      setProblem(null);
                    }}
                    onDescription={setDescription}
                    titleField={titleField}
                    problem={problem}
                  />
                </div>
              )}
              {picker && (
                <div className="tracecards-card-form-picker" hidden={tab === "text"}>
                  <PicturePicker
                    source={tab === "text" ? picker : tab}
                    title={title}
                    description={description}
                    picked={cover.pickedImage}
                    pickedGenerated={cover.pickedGenerated}
                    searchField={searchField}
                    onPickImage={cover.pickDownload}
                    onPickGenerated={cover.pick}
                    generateRequest={generateRequest}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
        <div ref={side} className="tracecards-card-form-side">
          <CardFace
            card={preview}
            cover={
              <CoverInput
                url={cover.url}
                imageKey={cover.key}
                initialCrop={cover.initialCrop}
                busy={cover.preparing}
                onFile={cover.pick}
                onRemove={cover.remove}
                onCrop={cover.setCrop}
              />
            }
            // On a picture's tab, the text is edited here, on the card. On the Text tab the card
            // shows the text as it's written; it has to be undefined then, not false, for that.
            text={
              tab === "text" && !textOnCard ? undefined : (
                <>
                  <EditableText
                    value={title}
                    shown={shownTitle(title, host.titleCase())}
                    className="tracecards-card-title"
                    label="Title"
                    placeholder="Add a title"
                    maxLength={MAX_TITLE}
                    problem={(changed) => cardTitleProblem(changed, deck, card)}
                    // Save is ready as soon as there's a title, not only once the field is left.
                    onInput={(changed) => {
                      setTitle(changed.trim());
                      setProblem(null);
                    }}
                    write={(changed) => {
                      setTitle(changed);
                      setProblem(null);
                      return Promise.resolve(true);
                    }}
                  />
                  <EditableText
                    value={description}
                    className="tracecards-card-description"
                    label="Description"
                    placeholder="Add a description"
                    multiline
                    maxLength={MAX_DESCRIPTION}
                    write={(changed) => {
                      setDescription(changed);
                      return Promise.resolve(true);
                    }}
                  />
                </>
              )
            }
          />
          {tab !== "text" && problem && (
            <div className="tracecards-card-form-problem" role="alert">
              {problem}
            </div>
          )}
          {!card && (
            <div className="tracecards-field">
              <label htmlFor={`${id}-deck`}>Save to:</label>
              <select
                id={`${id}-deck`}
                className="dropdown"
                value={deckName}
                onChange={(event) => {
                  setDeckName(event.target.value);
                  setProblem(null);
                }}
              >
                {decks.map((candidate) => (
                  <option key={candidate.name} value={candidate.name}>
                    {candidate.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <button
            type="button"
            className={saving ? "mod-cta is-saving" : "mod-cta"}
            disabled={missing !== null || saving || cover.preparing}
            aria-busy={saving}
            // Says why on hover, as Generate does: a disabled button doesn't get Obsidian's tooltips.
            title={missing ?? undefined}
            onClick={() => void submit()}
          >
            {card ? "Update card" : "Save card"}
            {/* While saving, which can take a moment when an image is downloaded first. */}
            {saving ? (
              <span className="tracecards-spinner" aria-hidden="true" />
            ) : (
              <span className="tracecards-shortcut">{host.modKey("Enter")}</span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
