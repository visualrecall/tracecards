import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_GENERATE_SETTINGS,
  fillPrompt,
  geminiProvider,
  parseGenerateSettings,
  parseIdeas,
  parseImage,
  PICTURE_STYLES,
  promptsText,
  styleText,
} from "../src/generate";
import type { Host, HttpRequest, HttpResponse } from "../src/host";

// Every request here goes to a stand-in host: nothing reaches Gemini, which charges for each call.

// The client waits with the window's timers, which these tests, run outside a browser, lack.
vi.stubGlobal("window", globalThis);

const json = (status: number, data: unknown): HttpResponse => ({
  status,
  contentType: "application/json",
  body: new TextEncoder().encode(JSON.stringify(data)).buffer,
});

/** A host that records what's sent and answers with `answer`. */
function fakeHost(answer: HttpResponse | Error) {
  const sent: HttpRequest[] = [];
  const host = {
    send: (request: HttpRequest) => {
      sent.push(request);
      return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
    },
  } as unknown as Host;
  return { host, sent };
}

const sentJson = (request: HttpRequest | undefined): unknown =>
  JSON.parse(new TextDecoder().decode(request!.body!.data));

const textAnswer = (text: string) => ({ candidates: [{ content: { parts: [{ text }] } }] });

describe("geminiProvider", () => {
  it("asks the text model for ideas as JSON, with the key in a header", async () => {
    const { host, sent } = fakeHost(
      json(200, textAnswer('{"ideas":[{"scene":"A ship","why":" Steady rowing "}]}')),
    );
    const result = await geminiProvider(host, "k3y").ideas("Card: Habits");
    expect(result).toEqual({ ok: true, value: [{ scene: "A ship", why: "Steady rowing" }] });
    expect(sent[0]!.url).toBe(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent",
    );
    expect(sent[0]!.url).not.toContain("k3y");
    expect(sent[0]!.headers).toEqual({ "x-goog-api-key": "k3y" });
    expect(sent[0]!.method).toBe("POST");
    expect(sentJson(sent[0])).toMatchObject({
      contents: [{ parts: [{ text: "Card: Habits" }] }],
      generationConfig: { responseMimeType: "application/json" },
    });
  });

  it("draws with the chosen model, a 3:2 picture of the idea in the style", async () => {
    const png = btoa("not really a png");
    const { host, sent } = fakeHost(
      json(200, {
        candidates: [
          { content: { parts: [{ inlineData: { mimeType: "image/png", data: png } }] } },
        ],
      }),
    );
    const result = await geminiProvider(host, "k").draw({
      prompt: "A ship rowing out of fog, in ink.",
      model: "gemini-3.1-flash-lite-image",
    });
    expect(result.ok && result.value.type).toBe("image/png");
    expect(result.ok && (await result.value.text())).toBe("not really a png");
    expect(sent[0]!.url).toContain("/gemini-3.1-flash-lite-image:generateContent");
    const body = sentJson(sent[0]) as {
      contents: { parts: { text: string }[] }[];
      generationConfig: unknown;
    };
    expect(body.generationConfig).toEqual({
      responseModalities: ["IMAGE"],
      imageConfig: { aspectRatio: "3:2" },
    });
    expect(body.contents[0]!.parts[0]!.text).toBe("A ship rowing out of fog, in ink.");
  });

  it("says to turn on billing when the key has no quota for pictures", async () => {
    const { host } = fakeHost(
      json(429, {
        error: {
          code: 429,
          message:
            "Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 0",
        },
      }),
    );
    const result = await geminiProvider(host, "k").draw({ prompt: "p", model: "m" });
    expect(result).toEqual({
      ok: false,
      problem: "This key has no quota for pictures. Turn on billing for it in Google AI Studio.",
    });
  });

  it("tells a wrong key, a busy Gemini and no connection apart", async () => {
    const wrongKey = fakeHost(json(400, { error: { message: "API key not valid." } }));
    const busy = fakeHost(json(429, { error: { message: "Resource exhausted." } }));
    const offline = fakeHost(new Error("offline"));
    const problem = async (host: Host) => {
      const result = await geminiProvider(host, "k").ideas("p");
      return result.ok ? null : result.problem;
    };
    expect(await problem(wrongKey.host)).toMatch(/didn’t accept the API key/);
    expect(await problem(busy.host)).toMatch(/busy/);
    expect(await problem(offline.host)).toMatch(/didn’t answer/);
  });

  it("says so when the image model answers without a picture, as when it refuses", async () => {
    const { host } = fakeHost(json(200, { candidates: [{ finishReason: "IMAGE_SAFETY" }] }));
    const result = await geminiProvider(host, "k").draw({ prompt: "p", model: "m" });
    expect(result.ok).toBe(false);
  });
});

describe("parseIdeas", () => {
  it("reads the scenes and whys, skipping empty and odd ones", () => {
    const answer = '{"ideas":[{"scene":"One","why":"So"},{"scene":""},3,"Two"]}';
    expect(parseIdeas(textAnswer(answer))).toEqual([
      { scene: "One", why: "So" },
      { scene: "Two", why: "" },
    ]);
  });

  it("finds none in text that isn't the JSON asked for", () => {
    expect(parseIdeas(textAnswer("Here are some ideas"))).toEqual([]);
    expect(parseIdeas(null)).toEqual([]);
  });
});

describe("parseImage", () => {
  it("finds no picture in an answer without one", () => {
    expect(parseImage(textAnswer("Sorry"))).toBeNull();
    expect(parseImage({})).toBeNull();
  });
});

describe("parseGenerateSettings", () => {
  it("keeps what it knows and falls back to the defaults for the rest", () => {
    expect(parseGenerateSettings(undefined)).toEqual(DEFAULT_GENERATE_SETTINGS);
    expect(
      parseGenerateSettings({
        model: "gemini-3-pro-image",
        prompt: "default-v9",
        customPrompt: "Mine {title}",
        style: "random",
        customStyle: 4,
      }),
    ).toEqual({
      model: "gemini-3-pro-image",
      prompt: "default-v1",
      customPrompt: "Mine {title}",
      customPicturePrompt: "",
      style: "random",
      customStyle: "",
    });
  });
});

describe("prompts and styles", () => {
  it("fills in the card, leaving names it doesn't have", () => {
    expect(fillPrompt("{title}: {description} {other}", { title: "T", description: "" })).toBe(
      "T:  {other}",
    );
  });

  it("uses the custom prompt and style when they're chosen", () => {
    const settings = {
      ...DEFAULT_GENERATE_SETTINGS,
      prompt: "custom",
      customPrompt: "Mine",
      customPicturePrompt: "Draw {idea}",
      style: "custom",
      customStyle: " Poster ",
    };
    expect(promptsText(settings)).toEqual({ ideas: "Mine", picture: "Draw {idea}" });
    expect(styleText(settings)).toBe("Poster");
  });

  it("draws Random from the built-in styles", () => {
    const settings = { ...DEFAULT_GENERATE_SETTINGS, style: "random" };
    expect(styleText(settings, () => 0.99)).toBe(PICTURE_STYLES.at(-1)!.text);
  });
});
