import { describe, it, expect, vi, afterEach } from "vitest";
import { GeminiProvider, ProviderError, providerHint } from "@/lib/ai/providers";

const msgs = [{ role: "user" as const, content: "hello" }];
const signal = new AbortController().signal;

afterEach(() => vi.unstubAllGlobals());

describe("provider errors", () => {
  it("hints are status-specific and never contain a key", () => {
    expect(providerHint("gemini", 400)).toContain("GEMINI_API_KEY");
    expect(providerHint("openai", 429)).toContain("quota");
    expect(providerHint("gemini", 404)).toContain("AI_MODEL");
    const e = new ProviderError("Gemini", 403, providerHint("gemini", 403));
    expect(e.message).toContain("Gemini request failed (403)");
    expect(e.status).toBe(403);
  });
  it("Gemini falls back to the next model on 404 and streams from it", async () => {
    const sse = 'data: {"candidates":[{"content":{"parts":[{"text":"Hello "}]}}]}\n\ndata: {"candidates":[{"content":{"parts":[{"text":"there"}]}}]}';
    const fetchMock = vi.fn(async (url: unknown, _init?: unknown) => {
      const u = String(url);
      if (u.includes(":streamGenerateContent") && u.includes("gemini-3.8-flash")) {
        return new Response(sse, { status: 200, headers: { "Content-Type": "text/event-stream" } });
      }
      return new Response("{}", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const provider = new GeminiProvider("test-key", "gemini-2.5-flash");
    let out = "";
    for await (const chunk of provider.stream(msgs, signal)) out += chunk;
    expect(out).toBe("Hello there");
    // Key goes in a header, never in the URL
    const goodCall = fetchMock.mock.calls.find((c) => String(c[0]).includes("gemini-3.8-flash"));
    expect(goodCall).toBeTruthy();
    expect(String(goodCall?.[0])).not.toContain("test-key");
    expect((goodCall?.[1] as RequestInit).headers).toMatchObject({ "x-goog-api-key": "test-key" });
  });
  it("Gemini surfaces a ProviderError with status on auth failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("forbidden", { status: 403 })));
    const provider = new GeminiProvider("bad-key", "gemini-2.5-flash");
    await expect(async () => {
      for await (const _ of provider.stream(msgs, signal)) { /* drain */ }
    }).rejects.toMatchObject({ name: "ProviderError", status: 403 });
  });
  it("Gemini discovers key-available models via ListModels when static ids 404", async () => {
    const sse = 'data: {"candidates":[{"content":{"parts":[{"text":"discovered"}]}}]}';
    const fetchMock = vi.fn(async (url: unknown) => {
      const u = String(url);
      if (u.includes(":streamGenerateContent") && u.includes("gemini-3-flash")) {
        return new Response(sse, { status: 200, headers: { "Content-Type": "text/event-stream" } });
      }
      if (u.includes(":streamGenerateContent")) return new Response("{}", { status: 404 });
      if (u.includes(":generateContent")) return new Response("{}", { status: 404 });
      if (u.includes("/models")) {
        return new Response(JSON.stringify({
          models: [
            { name: "models/text-embedding-004", supportedGenerationMethods: ["embedContent"] },
            { name: "models/gemini-3-flash-preview", supportedGenerationMethods: ["generateContent", "streamGenerateContent"] },
            { name: "models/imagen-4.0-generate", supportedGenerationMethods: ["streamGenerateContent"] },
          ],
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      return new Response("{}", { status: 500 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const provider = new GeminiProvider("test-key", "gemini-2.5-flash");
    let out = "";
    for await (const chunk of provider.stream(msgs, signal)) out += chunk;
    expect(out).toBe("discovered");
  });
  it("Gemini falls back to non-streaming generateContent for a model without streaming", async () => {
    const fetchMock = vi.fn(async (url: unknown) => {
      const u = String(url);
      if (u.includes(":generateContent") && u.includes("gemini-3.8-flash")) {
        return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: "via generateContent" }] } }] }), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const provider = new GeminiProvider("test-key", "gemini-2.5-flash");
    let out = "";
    for await (const chunk of provider.stream(msgs, signal)) out += chunk;
    expect(out).toBe("via generateContent");
  });
  it("Gemini retries once then falls back to the next model on 503 high demand", async () => {
    const sse = 'data: {"candidates":[{"content":{"parts":[{"text":"recovered"}]}}]}';
    const fetchMock = vi.fn(async (url: unknown) => {
      const u = String(url);
      if (u.includes(":streamGenerateContent") && u.includes("gemini-3.8-flash")) {
        return new Response(sse, { status: 200, headers: { "Content-Type": "text/event-stream" } });
      }
      return new Response(JSON.stringify({ error: { message: "This model is currently experiencing high demand." } }), { status: 503 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const provider = new GeminiProvider("test-key", "gemini-2.5-flash");
    let out = "";
    for await (const chunk of provider.stream(msgs, signal)) out += chunk;
    expect(out).toBe("recovered");
  });
  it("error message includes models tried when everything 404s", async () => {
    const fetchMock = vi.fn(async (url: unknown) => {
      const u = String(url);
      if (u.includes("/models?")) return new Response(JSON.stringify({ models: [] }), { status: 200 });
      return new Response(JSON.stringify({ error: { message: "models/gemini-2.5-flash is not found for API version v1beta" } }), { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);
    const provider = new GeminiProvider("test-key", "gemini-9.9-ultra");
    let caught: unknown;
    try {
      for await (const _ of provider.stream(msgs, signal)) { /* drain */ }
    } catch (e) { caught = e; }
    expect(caught).toBeInstanceOf(ProviderError);
    expect((caught as Error).message).toContain("Tried models:");
    expect((caught as Error).message).toContain("gemini-9.9-ultra");
    expect((caught as Error).message).toContain("is not found for API version v1beta");
  });
});
