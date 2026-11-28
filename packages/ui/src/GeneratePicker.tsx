import { type KeyboardEvent, useEffect, useEffectEvent, useId, useRef, useState } from "react";
import {
  fillPrompt,
  GEMINI_KEY_PAGE,
  type GenerateResult,
  type PictureIdea,
  type GenerateSettings,
  geminiProvider,
  IMAGE_MODELS,
  PICTURE_STYLES,
  PROMPTS,
  promptsText,
  styleText,
} from "./generate";
import { useHost } from "./host";
import { Icon } from "./Icon";
import { ICONS } from "./icons";

interface GeneratePickerProps {
  /** The card's title and description as they're written now, filled into the ideas prompt. */
  title: string;
  description: string;
  /** The generated picture that's the cover, while it is. */
  picked: number | null;
  /** Puts a generated picture on the card, with its number among this form's pictures. */
  onPick: (picture: Blob, id: number) => void;
  /**
   * Counts the times Generate was chosen in the form. Each time, the ideas come if there are none
   * yet, and the keys go to the first one's Draw.
   */
  request: number;
}

interface Idea {
  /** Its number in the list, for good: Other scenes and the user's own go on counting. */
  number: number;
  /** The scene, which Draw draws. */
  text: string;
  /** How it brings the card to mind, shown under it; "" for the user's own. */
  why: string;
}

interface Picture {
  id: number;
  url: string;
  blob: Blob;
  /** The number of the idea it was drawn from, shown on it. */
  idea: number;
  ideaText: string;
  why: string;
}

/**
 * Generate, beside Pixabay in the card form: ideas for a picture of the card, written by a text
 * model, each with Draw, which draws it in the chosen style and puts it on the card. The user's
 * own idea can be drawn too. Pictures stay in memory; only the one saved with the card is kept.
 */
export function GeneratePicker(props: GeneratePickerProps) {
  const host = useHost();
  // Read again when the user comes back from settings, where it's set.
  const [key, setKey] = useState(() => host.geminiKey());
  const recheckKey = () => setKey(host.geminiKey());
  if (!key) {
    return (
      <div className="tracecards-picture-note" onFocus={recheckKey} onPointerEnter={recheckKey}>
        <Icon name={ICONS.generate} />
        <div className="tracecards-picture-note-title">Generate a picture with Gemini</div>
        <div>
          Add your Gemini API key in Tracecards’ settings. Google charges your account for each
          picture, a few cents, so the key needs billing turned on.
        </div>
        <div className="tracecards-picture-note-actions">
          <button type="button" onClick={host.openSettings}>
            Open settings
          </button>
          <a href={GEMINI_KEY_PAGE} target="_blank" rel="noopener noreferrer">
            Get a key
          </a>
        </div>
      </div>
    );
  }
  return <Generator {...props} apiKey={key} />;
}

function Generator({
  title,
  description,
  picked,
  onPick,
  request,
  apiKey,
}: GeneratePickerProps & { apiKey: string }) {
  const host = useHost();
  const provider = geminiProvider(host, apiKey);
  const [settings, setSettings] = useState(() => host.generateSettings());
  const change = (changes: Partial<GenerateSettings>) => {
    const next = { ...settings, ...changes };
    setSettings(next);
    host.saveGenerateSettings(next);
  };

  const [ideas, setIdeas] = useState<Idea[] | null>(null);
  const [thinking, setThinking] = useState(false);
  const nextNumber = useRef(1);
  // The ideas being drawn. Each shows Drawing… until its picture comes, and can't be drawn again
  // meanwhile, so a second press doesn't pay for a second picture by mistake.
  const [drawingIdeas, setDrawingIdeas] = useState<ReadonlySet<number>>(new Set());
  const [own, setOwn] = useState("");
  const [promptOpen, setPromptOpen] = useState(false);
  const [pictures, setPictures] = useState<Picture[]>([]);
  const [drawing, setDrawing] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const nextPicture = useRef(1);
  const list = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const id = useId();
  const focusFirstDraw = () =>
    list.current
      ?.querySelector<HTMLElement>(".tracecards-idea button")
      ?.focus({ preventScroll: true });

  // The pictures' object URLs, released when the form closes.
  const urls = useRef<string[]>([]);
  useEffect(() => {
    const made = urls.current;
    return () => made.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  const noTitle = title.trim() === "";
  const usesCustom = settings.style === "custom";
  const noStyle = usesCustom && settings.customStyle.trim() === "";

  const getIdeas = async (focus = false) => {
    if (thinking || noTitle) return;
    if (promptsText(settings).ideas.trim() === "") {
      setProblem("Write the prompt for the ideas first.");
      return;
    }
    setThinking(true);
    setProblem(null);
    const prompt = fillPrompt(promptsText(settings).ideas, {
      title: title.trim(),
      description: description.trim(),
    });
    let result: GenerateResult<PictureIdea[]>;
    try {
      result = await provider.ideas(prompt);
    } catch (error) {
      console.error("Tracecards couldn't read Gemini's ideas", error);
      result = { ok: false, problem: "Something went wrong with the ideas. Try again." };
    }
    setThinking(false);
    if (!result.ok) {
      setProblem(result.problem);
      return;
    }
    setIdeas(
      result.value.map(({ scene, why }) => ({ number: nextNumber.current++, text: scene, why })),
    );
    // Once they're shown.
    if (focus) window.requestAnimationFrame(focusFirstDraw);
  };

  // Generate chosen in the form: the ideas come at once, if there are none yet, and the keys go
  // to the first one's Draw. Once per press: React runs effects twice in development.
  const handled = useRef(0);
  const onRequest = useEffectEvent(() => {
    if (handled.current === request) return;
    handled.current = request;
    if (ideas) focusFirstDraw();
    else void getIdeas(true);
  });
  useEffect(() => {
    // Just after, rather than in the effect itself, as asking for ideas changes what's shown.
    if (request > 0) queueMicrotask(onRequest);
  }, [request]);

  // What Draw sends for an idea: the picture prompt with the scene and the style filled in.
  const picturePrompt = (idea: Idea) =>
    fillPrompt(promptsText(settings).picture, { idea: idea.text, style: styleText(settings) });

  // The same prompt on the clipboard, to draw the idea with another tool.
  const copyPrompt = async (idea: Idea) => {
    try {
      await navigator.clipboard.writeText(picturePrompt(idea));
      host.notify("Prompt copied");
    } catch {
      host.notify("Couldn't copy the prompt");
    }
  };

  const draw = async (idea: Idea) => {
    if (noStyle) return;
    if (promptsText(settings).picture.trim() === "") {
      setProblem("Write the prompt for the picture first.");
      return;
    }
    if (drawingIdeas.has(idea.number)) return;
    setDrawingIdeas((current) => new Set(current).add(idea.number));
    setDrawing((current) => current + 1);
    setProblem(null);
    // The new picture's tile, first in the grid, may be below what's in view: it's scrolled to,
    // once shown, so the picture is seen coming.
    window.requestAnimationFrame(() =>
      grid.current
        ?.querySelector(".tracecards-picture-loading")
        ?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
    );
    let result: GenerateResult<Blob>;
    try {
      result = await provider.draw({ prompt: picturePrompt(idea), model: settings.model });
    } catch (error) {
      console.error("Tracecards couldn't read Gemini's picture", error);
      result = { ok: false, problem: "Something went wrong with the picture. Try again." };
    }
    setDrawing((current) => current - 1);
    setDrawingIdeas((current) => {
      const next = new Set(current);
      next.delete(idea.number);
      return next;
    });
    if (!result.ok) {
      setProblem(result.problem);
      return;
    }
    const url = URL.createObjectURL(result.value);
    urls.current.push(url);
    const picture: Picture = {
      id: nextPicture.current++,
      url,
      blob: result.value,
      idea: idea.number,
      ideaText: idea.text,
      why: idea.why,
    };
    // The newest first, and on the card, as picking it would.
    setPictures((current) => [picture, ...current]);
    onPick(picture.blob, picture.id);
  };

  // The user's own idea joins the list with the next number, and the field empties for another.
  const drawOwn = () => {
    const text = own.trim();
    if (!text || noStyle) return;
    const idea = { number: nextNumber.current++, text, why: "" };
    setIdeas((current) => [...(current ?? []), idea]);
    setOwn("");
    void draw(idea);
  };

  const builtIn = PROMPTS.find((prompt) => prompt.id === settings.prompt);
  const texts = promptsText(settings);
  // Editing either text makes the pair the custom one, starting from the texts shown.
  const editPrompt = (part: "ideas" | "picture", text: string) =>
    change({
      prompt: "custom",
      customPrompt: part === "ideas" ? text : texts.ideas,
      customPicturePrompt: part === "picture" ? text : texts.picture,
    });
  const model = IMAGE_MODELS.find((candidate) => candidate.id === settings.model);

  return (
    <div className="tracecards-generate">
      <div className="tracecards-generate-row">
        <select
          className="dropdown"
          aria-label="Image model"
          title={model?.about}
          value={settings.model}
          onChange={(event) => change({ model: event.target.value })}
        >
          {IMAGE_MODELS.map((candidate) => (
            <option key={candidate.id} value={candidate.id}>
              {candidate.name}
            </option>
          ))}
        </select>
        <select
          className="dropdown"
          aria-label="Prompts"
          value={settings.prompt}
          onChange={(event) => {
            const prompt = event.target.value;
            // The custom prompts start as a copy of the ones they were chosen from, the first time.
            const first = prompt === "custom" && !settings.customPrompt;
            change({
              prompt,
              customPrompt: first ? texts.ideas : settings.customPrompt,
              customPicturePrompt: first ? texts.picture : settings.customPicturePrompt,
            });
          }}
        >
          {PROMPTS.map((prompt, index) => (
            <option key={prompt.id} value={prompt.id}>
              {prompt.name}
              {index === 0 && PROMPTS.length > 1 ? " (newest)" : ""}
            </option>
          ))}
          <option value="custom">Custom prompts</option>
        </select>
        <select
          className="dropdown"
          aria-label="Style"
          value={settings.style}
          onChange={(event) => change({ style: event.target.value })}
        >
          <option value="random">Random style</option>
          {PICTURE_STYLES.map((style) => (
            <option key={style.id} value={style.id}>
              {style.name}
            </option>
          ))}
          <option value="custom">Custom style</option>
        </select>
        <button
          type="button"
          className="tracecards-link-button"
          aria-expanded={promptOpen}
          onClick={() => setPromptOpen(!promptOpen)}
        >
          {promptOpen ? "▾" : "▸"} {builtIn ? `See ${builtIn.name}’s prompts` : "Custom prompts"}
        </button>
        <button
          type="button"
          className="mod-cta tracecards-generate-ideas"
          aria-disabled={noTitle || thinking}
          aria-busy={thinking}
          title={noTitle ? "Add a title first." : undefined}
          onClick={() => void getIdeas()}
        >
          {thinking ? "Suggesting…" : ideas ? "Other scenes" : "Suggest scenes"}
          {thinking && <span className="tracecards-spinner" aria-hidden="true" />}
        </button>
      </div>
      {usesCustom && (
        <input
          type="text"
          className="tracecards-generate-style"
          placeholder="Your style, such as “1950s travel poster, flat colours”"
          aria-label="Your style"
          value={settings.customStyle}
          onChange={(event) => change({ customStyle: event.target.value })}
        />
      )}
      {promptOpen && (
        <div className="tracecards-generate-prompt">
          <label className="tracecards-generate-prompt-label" htmlFor={`${id}-ideas`}>
            Ideas
          </label>
          <textarea
            id={`${id}-ideas`}
            rows={5}
            spellCheck={false}
            value={texts.ideas}
            onChange={(event) => editPrompt("ideas", event.target.value)}
          />
          <div className="tracecards-hint">
            Asks for ideas for the picture. {"{title}"} and {"{description}"} are filled in from the
            card.
          </div>
          <label className="tracecards-generate-prompt-label" htmlFor={`${id}-picture`}>
            Picture
          </label>
          <textarea
            id={`${id}-picture`}
            rows={3}
            spellCheck={false}
            value={texts.picture}
            onChange={(event) => editPrompt("picture", event.target.value)}
          />
          <div className="tracecards-hint">
            Draws the idea you choose. {"{idea}"} and {"{style}"} are filled in.
            {builtIn
              ? ` Editing either makes them your custom prompts; ${builtIn.name} stays as it is.`
              : " They’re remembered."}
          </div>
        </div>
      )}
      {problem && (
        <div className="tracecards-generate-problem" role="alert">
          {problem}
        </div>
      )}
      {(ideas || thinking) && (
        <div ref={list} className="tracecards-ideas">
          {thinking && !ideas
            ? [0, 1, 2].map((index) => <div key={index} className="tracecards-idea-loading" />)
            : ideas?.map((idea) => (
                <div key={idea.number} className="tracecards-idea">
                  <span className="tracecards-idea-text">
                    <span className="tracecards-idea-number">{idea.number}</span>
                    {idea.text}
                    {idea.why && <span className="tracecards-idea-why">{idea.why}</span>}
                  </span>
                  <div className="tracecards-idea-actions">
                    <button
                      type="button"
                      aria-disabled={noStyle || drawingIdeas.has(idea.number)}
                      aria-busy={drawingIdeas.has(idea.number)}
                      title={noStyle ? "Write your style first." : undefined}
                      onClick={() => void draw(idea)}
                    >
                      {drawingIdeas.has(idea.number) ? "Drawing…" : "Draw"}
                      {drawingIdeas.has(idea.number) && (
                        <span className="tracecards-spinner" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      className="clickable-icon"
                      aria-label="Copy prompt"
                      onClick={() => void copyPrompt(idea)}
                    >
                      <Icon name={ICONS.copyPrompt} />
                    </button>
                  </div>
                </div>
              ))}
          <div className="tracecards-idea is-own">
            <input
              type="text"
              placeholder="Your own idea"
              aria-label="Your own idea"
              value={own}
              onChange={(event) => setOwn(event.target.value)}
              onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
                if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
                event.preventDefault();
                drawOwn();
              }}
            />
            <button type="button" aria-disabled={!own.trim() || noStyle} onClick={drawOwn}>
              Draw
            </button>
          </div>
        </div>
      )}
      {(pictures.length > 0 || drawing > 0) && (
        <>
          <div ref={grid} className="tracecards-picture-grid">
            {Array.from({ length: drawing }, (_, index) => (
              <div key={`drawing-${index}`} className="tracecards-picture-loading" />
            ))}
            {pictures.map((picture) => (
              <button
                key={picture.id}
                type="button"
                className="tracecards-picture-tile"
                aria-pressed={picked === picture.id}
                title={`${picture.idea}. ${picture.ideaText}${picture.why ? `\n${picture.why}` : ""}`}
                onClick={() => onPick(picture.blob, picture.id)}
              >
                <img src={picture.url} alt="" draggable={false} />
                <span className="tracecards-picture-number">{picture.idea}</span>
                {picked === picture.id && (
                  <span className="tracecards-picture-check">
                    <Icon name={ICONS.picked} />
                  </span>
                )}
              </button>
            ))}
          </div>
          <div className="tracecards-picture-meta">
            <span>
              Made with Gemini. The one you pick is saved in your vault; the others go when the form
              closes.
            </span>
          </div>
        </>
      )}
    </div>
  );
}
