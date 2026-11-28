import { type Host, type HttpResponse, isRecord, responseJson } from "./host";

// Generating a cover with AI, with the user's own key, in two steps: a text model writes a few
// ideas for a picture that would bring the card to mind, and the user draws the one they choose,
// in a style, with an image model. Gemini is the one provider so far. The README discloses this,
// with the other network use.

/** A provider of the two steps. Gemini is the only one so far; others can sit beside it. */
export interface PictureProvider {
  /** Ideas for a picture of the card, written by the text model from `prompt`, filled in. */
  ideas: (prompt: string) => Promise<GenerateResult<PictureIdea[]>>;
  /** One picture, drawn by the image model `model` from `prompt`, filled in. */
  draw: (request: { prompt: string; model: string }) => Promise<GenerateResult<Blob>>;
}

/** An idea for a picture: the scene to draw, and how it brings the card to mind. */
export interface PictureIdea {
  scene: string;
  /** A short sentence on how the scene connects to the card, or "" when there's none. */
  why: string;
}

export type GenerateResult<T> = { ok: true; value: T } | { ok: false; problem: string };

/**
 * A built-in pair of prompts: one for the ideas, one for the picture. New versions go first; older
 * ones stay, for whoever uses them.
 */
export interface Prompts {
  id: string;
  name: string;
  /** For the text model, with `{title}` and `{description}`, filled in from the card. */
  ideas: string;
  /**
   * For the image model, with `{idea}` and `{style}`. The card's own text isn't in it, as image
   * models tend to write such words into the picture.
   */
  picture: string;
}

export const PROMPTS: readonly Prompts[] = [
  {
    id: "default-v1",
    name: "Default v1",
    ideas:
      "Someone wants to remember this flashcard by picturing it.\n\nCard: {title}\n{description}\n\nWrite 3 ideas for a picture that would make the card easy to remember. Each idea is one striking image you could take in at a glance and still see with your eyes closed: a familiar thing or person with one clear twist that shows what the card means. It can be a still object or a moment of action. No symbols to decode, and nothing extra. Make the 3 differ from each other. No words, letters or numbers in the picture. For each, give the scene in one sentence, and in a few words why it brings the card to mind.",
    picture:
      "A picture of this scene: {idea}\nStyle: {style}\nShow it plainly: the main subject large, its twist clear at a glance, a simple background, nothing else. No words, letters or numbers.",
  },
];

export interface PictureStyle {
  id: string;
  name: string;
  /** What the image model is told about the style. */
  text: string;
}

export const PICTURE_STYLES: readonly PictureStyle[] = [
  {
    id: "storybook",
    name: "Storybook",
    text: "Soft, painterly storybook illustration, dreamlike, muted colours.",
  },
  {
    id: "editorial",
    name: "Editorial",
    text: "Modern editorial illustration, flat shapes, a bold limited palette, plenty of space.",
  },
  {
    id: "collage",
    name: "Collage",
    text: "Surreal paper collage of cut-out photographs and textures.",
  },
  {
    id: "lowpoly",
    name: "Low poly",
    text: "Isometric low-poly 3D scene, soft light, clean pastel colours.",
  },
  { id: "tarot", name: "Tarot", text: "Ornate tarot card art, gold linework, symbolic, framed." },
  { id: "ink", name: "Ink", text: "Loose black ink sketch with one accent colour." },
  {
    id: "watercolour",
    name: "Watercolour",
    text: "Loose watercolour on textured paper, soft edges.",
  },
];

export interface ImageModel {
  id: string;
  name: string;
  /** Shown on hover: what it's like and what a picture costs. */
  about: string;
}

/** Gemini's image models, with what Google charged for a 1K picture in November 2026. */
export const IMAGE_MODELS: readonly ImageModel[] = [
  {
    id: "gemini-3.1-flash-lite-image",
    name: "Nano Banana 2 Lite",
    about: "Fast. About 3.4¢ a picture.",
  },
  { id: "gemini-3.1-flash-image", name: "Nano Banana 2", about: "About 6.7¢ a picture." },
  {
    id: "gemini-3-pro-image",
    name: "Nano Banana Pro",
    about: "Sharpest, slowest. About 13¢ a picture.",
  },
];

/** The text model that writes the ideas: cheap and quick, a fraction of a cent for a card. */
const IDEAS_MODEL = "gemini-3.1-flash-lite";

/** How long to wait for the ideas, and for a picture, which Pro can take a while to draw. */
const IDEAS_WAIT_MS = 60_000;
const PICTURE_WAIT_MS = 180_000;

/** At most this many ideas are shown, whatever a custom prompt asks for. */
const MAX_IDEAS = 6;

/** Where to make a key. */
export const GEMINI_KEY_PAGE = "https://aistudio.google.com/apikey";

/** What Generate remembers between cards, in the plugin's settings. */
export interface GenerateSettings {
  /** The image model's id. */
  model: string;
  /** A built-in pair of prompts' id, or "custom". */
  prompt: string;
  /** The user's own prompt for the ideas, once they've written one. */
  customPrompt: string;
  /** The user's own prompt for the picture, once they've written one. */
  customPicturePrompt: string;
  /** A style's id, "random" or "custom". */
  style: string;
  /** The user's own style, once they've written one. */
  customStyle: string;
}

export const DEFAULT_GENERATE_SETTINGS: GenerateSettings = {
  model: IMAGE_MODELS[0]!.id,
  prompt: PROMPTS[0]!.id,
  customPrompt: "",
  customPicturePrompt: "",
  style: PICTURE_STYLES[0]!.id,
  customStyle: "",
};

/**
 * Saved Generate settings, with the defaults for anything missing or unknown. A prompt or model
 * this release doesn't know, saved by a newer one on another device, falls back to the default.
 */
export function parseGenerateSettings(saved: unknown): GenerateSettings {
  const data = isRecord(saved) ? saved : {};
  const text = (value: unknown) => (typeof value === "string" ? value : "");
  const defaults = DEFAULT_GENERATE_SETTINGS;
  return {
    model: IMAGE_MODELS.some((model) => model.id === data.model)
      ? (data.model as string)
      : defaults.model,
    prompt:
      data.prompt === "custom" || PROMPTS.some((prompt) => prompt.id === data.prompt)
        ? (data.prompt as string)
        : defaults.prompt,
    customPrompt: text(data.customPrompt),
    customPicturePrompt: text(data.customPicturePrompt),
    style:
      data.style === "random" ||
      data.style === "custom" ||
      PICTURE_STYLES.some((style) => style.id === data.style)
        ? (data.style as string)
        : defaults.style,
    customStyle: text(data.customStyle),
  };
}

/** The pair of prompts the settings choose, as written, before they're filled in. */
export function promptsText(settings: GenerateSettings): { ideas: string; picture: string } {
  if (settings.prompt === "custom") {
    return { ideas: settings.customPrompt, picture: settings.customPicturePrompt };
  }
  const { ideas, picture } = PROMPTS.find((prompt) => prompt.id === settings.prompt) ?? PROMPTS[0]!;
  return { ideas, picture };
}

/** A prompt with its `{name}`s filled in. Names it doesn't have are left as they are. */
export function fillPrompt(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => values[name] ?? whole);
}

/**
 * The text of the style to draw in: the chosen one, the user's own, or for Random, one of the
 * built-in styles, a different one each time.
 */
export function styleText(settings: GenerateSettings, random = Math.random): string {
  if (settings.style === "custom") return settings.customStyle.trim();
  if (settings.style === "random") {
    return PICTURE_STYLES[Math.floor(random() * PICTURE_STYLES.length)]!.text;
  }
  return (PICTURE_STYLES.find((style) => style.id === settings.style) ?? PICTURE_STYLES[0]!).text;
}

const GEMINI_API = "https://generativelanguage.googleapis.com/v1beta/models";

/** Gemini, through its API with the user's key, sent in a header rather than in the URL. */
export function geminiProvider(host: Host, key: string): PictureProvider {
  // Null when Gemini can't be reached, or hasn't answered in `waitMs`.
  const generate = async (
    model: string,
    body: unknown,
    waitMs: number,
  ): Promise<HttpResponse | null> => {
    let timer = 0;
    try {
      return await Promise.race([
        host.send({
          url: `${GEMINI_API}/${model}:generateContent`,
          method: "POST",
          headers: { "x-goog-api-key": key },
          body: {
            contentType: "application/json",
            data: new TextEncoder().encode(JSON.stringify(body)).buffer,
          },
        }),
        new Promise<null>((resolve) => {
          timer = window.setTimeout(() => resolve(null), waitMs);
        }),
      ]);
    } catch (error) {
      console.error("Tracecards couldn't reach Gemini", error);
      return null;
    } finally {
      window.clearTimeout(timer);
    }
  };

  return {
    ideas: async (prompt) => {
      const response = await generate(
        IDEAS_MODEL,
        {
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            // Ideas need little reasoning, and quick ones keep the wait short.
            thinkingConfig: { thinkingLevel: "minimal" },
            responseMimeType: "application/json",
            responseSchema: {
              type: "OBJECT",
              properties: {
                ideas: {
                  type: "ARRAY",
                  items: {
                    type: "OBJECT",
                    properties: { scene: { type: "STRING" }, why: { type: "STRING" } },
                    required: ["scene", "why"],
                  },
                },
              },
              required: ["ideas"],
            },
          },
        },
        IDEAS_WAIT_MS,
      );
      const failed = problem(response);
      if (failed) return { ok: false, problem: failed };
      const ideas = parseIdeas(responseJson(response!));
      return ideas.length > 0
        ? { ok: true, value: ideas.slice(0, MAX_IDEAS) }
        : { ok: false, problem: "Gemini didn’t write any ideas. Try again." };
    },
    draw: async ({ prompt, model }) => {
      const response = await generate(
        model,
        {
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "3:2" } },
        },
        PICTURE_WAIT_MS,
      );
      const failed = problem(response);
      if (failed) return { ok: false, problem: failed };
      const image = parseImage(responseJson(response!));
      return image
        ? { ok: true, value: image }
        : {
            ok: false,
            problem: "Gemini didn’t draw this one. Try again, or another idea or style.",
          };
    },
  };
}

/** What went wrong with a request, in words that say what to do, or null when it worked. */
function problem(response: HttpResponse | null): string | null {
  if (!response) return "Gemini didn’t answer. Check your connection, then try again.";
  const { status } = response;
  if (status === 200) return null;
  const error = responseJson(response);
  const message =
    isRecord(error) && isRecord(error.error) && typeof error.error.message === "string"
      ? error.error.message
      : "";
  if (status === 400 && /api key/i.test(message)) {
    return "Gemini didn’t accept the API key. Check it in Tracecards’ settings.";
  }
  if (status === 401 || status === 403) {
    return "Gemini didn’t accept the API key. Check it in Tracecards’ settings.";
  }
  if (status === 429) {
    // A key without billing has no quota for images at all.
    return /limit: 0\b|free_tier/i.test(message)
      ? "This key has no quota for pictures. Turn on billing for it in Google AI Studio."
      : "Gemini is busy, or the key has reached its limit. Try again in a minute.";
  }
  if (status >= 500) return "Gemini isn’t answering right now. Try again in a minute.";
  return `Gemini couldn’t do that (${status}).`;
}

/**
 * The ideas in the text model's answer: JSON with an `ideas` list of scenes and whys, as the
 * schema asks. A plain string is taken as a scene without a why.
 */
export function parseIdeas(answer: unknown): PictureIdea[] {
  const text = firstParts(answer)
    .map((part) => (typeof part.text === "string" ? part.text : ""))
    .join("");
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return [];
  }
  const ideas = isRecord(parsed) ? parsed.ideas : undefined;
  if (!Array.isArray(ideas)) return [];
  const trimmed = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  return ideas
    .map((idea) =>
      typeof idea === "string"
        ? { scene: idea.trim(), why: "" }
        : isRecord(idea)
          ? { scene: trimmed(idea.scene), why: trimmed(idea.why) }
          : { scene: "", why: "" },
    )
    .filter((idea) => idea.scene !== "");
}

/** The picture in the image model's answer, or null when it drew none, such as when it refused. */
export function parseImage(answer: unknown): Blob | null {
  for (const part of firstParts(answer)) {
    const data = part.inlineData;
    if (!isRecord(data) || typeof data.data !== "string") continue;
    const type = typeof data.mimeType === "string" ? data.mimeType : "image/png";
    try {
      return new Blob([Uint8Array.from(atob(data.data), (char) => char.charCodeAt(0))], { type });
    } catch {
      return null;
    }
  }
  return null;
}

/** The parts of the answer's first candidate. */
function firstParts(answer: unknown): Record<string, unknown>[] {
  if (!isRecord(answer) || !Array.isArray(answer.candidates)) return [];
  const candidate: unknown = answer.candidates[0];
  if (!isRecord(candidate) || !isRecord(candidate.content)) return [];
  const { parts } = candidate.content;
  return Array.isArray(parts) ? parts.filter(isRecord) : [];
}
