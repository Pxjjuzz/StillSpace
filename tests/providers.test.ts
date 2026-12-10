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
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response("not found", { status: 404 }))
      .mockResolvedValueOnce(new Response(sse, { status: 200, headers: { "Content-Type": "text/event-stream" } }));
    vi.stubGlobal("fetch", fetchMock);
    const provider = new GeminiProvider("test-key", "gemini-2.5-flash");
    let out = "";
    for await (const chunk of provider.stream(msgs, signal)) out += chunk;
    expect(out).toBe("Hello there");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    // Key goes in a header, never in the URL
    const url = String(fetchMock.mock.calls[1][0]);
    expect(url).not.toContain("test-key");
    expect((fetchMock.mock.calls[1][1] as RequestInit).headers).toMatchObject({ "x-goog-api-key": "test-key" });
  });
  it("Gemini surfaces a ProviderError with status on auth failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("forbidden", { status: 403 })));
    const provider = new GeminiProvider("bad-key", "gemini-2.5-flash");
    await expect(async () => {
      for await (const _ of provider.stream(msgs, signal)) { /* drain */ }
    }).rejects.toMatchObject({ name: "ProviderError", status: 403 });
  });
});
