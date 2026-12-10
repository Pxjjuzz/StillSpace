import type { ChatTurn } from "./prompts";
import type { SupportStyle, LanguageCode, Category } from "../core";

export interface AIProvider {
  name: string;
  isDemo?: boolean;
  stream(messages: ChatTurn[], signal: AbortSignal): AsyncGenerator<string>;
}

/** Safe, user-facing provider error. Contains only provider name + HTTP status + a hint — never keys or upstream bodies. */
export class ProviderError extends Error {
  status?: number;
  provider: string;
  constructor(provider: string, status: number | undefined, hint: string, detail = "") {
    super(`${provider} request failed${status ? ` (${status})` : ""}. ${hint}${detail ? ` ${detail}` : ""}`.trim());
    this.name = "ProviderError";
    this.provider = provider;
    this.status = status;
  }
}

/** Extract Google/OpenAI-style error.message from an error body (contains no secrets). */
async function errorDetail(res: Response): Promise<string> {
  try {
    const txt = await res.text();
    if (!txt) return "";
    const json = JSON.parse(txt) as { error?: { message?: string } };
    const msg = json.error?.message?.replace(/\s+/g, " ").trim().slice(0, 220);
    return msg ? `Provider said: ${msg}` : "";
  } catch { return ""; }
}

export function providerHint(provider: string, status: number): string {
  const keyName = provider === "gemini" ? "GEMINI_API_KEY" : provider === "openai" ? "OPENAI_API_KEY" : "the provider API key";
  if (status === 400) return `The request was rejected — for Gemini this usually means the API key is invalid. Check ${keyName} in your environment variables (no extra spaces or quotes), then redeploy.`;
  if (status === 401 || status === 403) return `Check that ${keyName} is correct, active, and allowed to use this model/service, then redeploy.`;
  if (status === 404) return `The configured model was not found. Check AI_MODEL, or unset it to use the default model.`;
  if (status === 429) return `Rate limit or quota exceeded. Check the provider's usage/quota/billing, wait a moment, then retry.`;
  if (status >= 500) return `The provider is having a temporary outage. Please retry in a moment.`;
  return `Check ${keyName} and AI_MODEL in your environment variables, then redeploy.`;
}

async function* sseChunks(res: Response, signal: AbortSignal): AsyncGenerator<string> {
  if (!res.body) throw new Error("Empty response body from AI provider.");
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const parseLine = (line: string): string => {
    const t = line.trim();
    if (!t.startsWith("data:")) return "";
    const data = t.slice(5).trim();
    if (data === "[DONE]") return "";
    try {
      const json = JSON.parse(data);
      return json.choices?.[0]?.delta?.content ?? json.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "";
    } catch { return ""; }
  };
  while (true) {
    if (signal.aborted) { await reader.cancel().catch(() => {}); return; }
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      const text = parseLine(line);
      if (text) yield text;
    }
  }
  // Flush a final line that arrived without a trailing newline.
  const tail = parseLine(buffer);
  if (tail) yield tail;
}

export class OpenAIProvider implements AIProvider {
  name = "openai";
  constructor(private apiKey: string, private model: string) {}
  async *stream(messages: ChatTurn[], signal: AbortSignal) {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST", signal,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.apiKey}` },
      body: JSON.stringify({ model: this.model, messages, stream: true, temperature: 0.7 }),
    });
    if (!res.ok) throw new ProviderError("OpenAI", res.status, providerHint("openai", res.status));
    yield* sseChunks(res, signal);
  }
}

export class GeminiProvider implements AIProvider {
  name = "gemini";
  constructor(private apiKey: string, private model: string) {}
  private modelCandidates(): string[] {
    const wanted = [this.model, "gemini-3.8-flash", "gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash"].filter(Boolean);
    return [...new Set(wanted)];
  }
  private async fetchStream(model: string, system: string, contents: unknown[], signal: AbortSignal): Promise<Response> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;
    return fetch(url, {
      method: "POST", signal,
      headers: { "Content-Type": "application/json", "x-goog-api-key": this.apiKey },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { temperature: 0.7 } }),
    });
  }
  private async fetchGenerate(model: string, system: string, contents: unknown[], signal: AbortSignal): Promise<Response> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    return fetch(url, {
      method: "POST", signal,
      headers: { "Content-Type": "application/json", "x-goog-api-key": this.apiKey },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: system }] }, contents, generationConfig: { temperature: 0.7 } }),
    });
  }
  /** Ask Google which models THIS key can actually call — handles retired/renamed model ids without guessing. */
  private async discoverModels(signal: AbortSignal): Promise<string[]> {
    try {
      const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200", {
        headers: { "x-goog-api-key": this.apiKey }, signal,
      });
      if (!res.ok) return [];
      const json = (await res.json()) as { models?: { name?: string; supportedGenerationMethods?: string[] }[] };
      const usable = (json.models ?? [])
        .filter((m) => m.name && ((m.supportedGenerationMethods ?? []).includes("streamGenerateContent") || (m.supportedGenerationMethods ?? []).includes("generateContent")))
        .map((m) => (m.name as string).replace(/^models\//, ""))
        .filter((id) => !/(image|imagen|embedding|aqa|robotics|veo|tts|audio|vision)/i.test(id));
      const rank = (id: string) => (id.includes("flash") ? 0 : id.includes("pro") ? 1 : 2);
      return usable.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b)).slice(0, 5);
    } catch { return []; }
  }
  async *stream(messages: ChatTurn[], signal: AbortSignal) {
    const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
    const contents = messages.filter((m) => m.role !== "system").map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));
    const tried: string[] = [];
    let lastStatus = 0;
    let lastDetail = "";
    let succeeded = false;

    const self = this;
    const TRANSIENT = new Set([429, 500, 502, 503, 504]);
    const tryModels = async function* (models: string[]): AsyncGenerator<string> {
      for (const model of models) {
        if (tried.includes(model)) continue;
        tried.push(model);
        let res = await self.fetchStream(model, system, contents, signal);
        if (res.ok) { succeeded = true; yield* sseChunks(res, signal); return; }
        lastStatus = res.status;
        lastDetail = await errorDetail(res);
        if (TRANSIENT.has(res.status)) {
          // High demand / rate limit / provider hiccup: brief pause, one retry, then next model.
          await new Promise((r) => setTimeout(r, 700));
          if (signal.aborted) return;
          const retry = await self.fetchStream(model, system, contents, signal);
          if (retry.ok) { succeeded = true; yield* sseChunks(retry, signal); return; }
          lastStatus = retry.status;
          const retryDetail = await errorDetail(retry);
          if (retryDetail) lastDetail = retryDetail;
          continue;
        }
        if (res.status !== 404 && res.status !== 403) {
          throw new ProviderError("Gemini", res.status, providerHint("gemini", res.status), lastDetail);
        }
        // Some models/keys only expose the non-streaming method — try it for this model before moving on.
        const genRes = await self.fetchGenerate(model, system, contents, signal);
        if (genRes.ok) {
          try {
            const json = (await genRes.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
            const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
            if (text) { succeeded = true; yield text; return; }
          } catch { /* fall through to next model */ }
        } else {
          lastStatus = genRes.status;
          const genDetail = await errorDetail(genRes);
          if (genDetail) lastDetail = genDetail;
        }
      }
    };

    try {
      yield* tryModels(this.modelCandidates());
      if (succeeded) return;
      if (tried.length) {
        // Static candidates all unavailable for this key — discover what the key CAN use.
        const discovered = await this.discoverModels(signal);
        const fresh = discovered.filter((m) => !tried.includes(m));
        if (fresh.length) yield* tryModels(fresh);
        if (succeeded) return;
      }
    } catch (e) {
      if (e instanceof ProviderError) throw e;
      throw e;
    }
    const status = lastStatus || 404;
    const triedNote = tried.length ? `Tried models: ${tried.join(", ")}.` : "";
    throw new ProviderError("Gemini", status, providerHint("gemini", status), [triedNote, lastDetail].filter(Boolean).join(" "));
  }
}

export class OllamaProvider implements AIProvider {
  name = "ollama";
  constructor(private baseUrl: string, private model: string) {}
  async *stream(messages: ChatTurn[], signal: AbortSignal) {
    const base = this.baseUrl.replace(/\/$/, "");
    const res = await fetch(`${base}/api/chat`, {
      method: "POST", signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: this.model || "llama3.1", messages, stream: true }),
    });
    if (!res.ok) throw new ProviderError("Ollama", res.status, `Is Ollama running at ${base} with model "${this.model || "llama3.1"}" pulled (ollama pull)?`);
    if (!res.body) throw new Error("Empty response from Ollama.");
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    while (true) {
      if (signal.aborted) { await reader.cancel().catch(() => {}); return; }
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.trim()) continue;
        try {
          const json = JSON.parse(line);
          const text = json.message?.content ?? "";
          if (text) yield text;
          if (json.done) return;
        } catch { /* ignore partial */ }
      }
    }
  }
}

/** Clearly-labelled local demo responder. Used ONLY when explicitly enabled (AI_PROVIDER=demo or ALLOW_DEMO). */
export class DemoProvider implements AIProvider {
  name = "demo";
  isDemo = true;
  constructor(private opts: { style: SupportStyle; language: LanguageCode; category?: Category }) {}
  async *stream(_messages: ChatTurn[], signal: AbortSignal) {
    const text = demoReply(_messages, this.opts);
    const words = text.split(/(?<=\s)/);
    for (const w of words) {
      if (signal.aborted) return;
      yield w;
      await new Promise((r) => setTimeout(r, 18));
    }
  }
}

const DEMO: Record<string, { ack: string; q: string }> = {
  en: { ack: "Thank you for telling me that. It sounds like a lot to carry.", q: "What's been weighing on you the most right now?" },
  hi: { ack: "बताने के लिए धन्यवाद। यह सच में बहुत भारी लग रहा है।", q: "अभी सबसे ज़्यादा क्या मन पर भारी है?" },
  kn: { ack: "ಹೇಳಿದ್ದಕ್ಕಾಗಿ ಧನ್ಯವಾದ. ಇದು ನಿಜಕ್ಕೂ ಬಹಳ ಭಾರವಾಗಿರುವಂತೆ ತೋರುತ್ತದೆ.", q: "ಈಗ ಅತ್ಯಂತ ಹೆಚ್ಚು ನಿಮ್ಮ ಮನಸ್ಸಿನ ಮೇಲೆ ಏನಿದೆ?" },
  ta: { ack: "சொன்னதற்கு நன்றி. இது உண்மையில் மிகவும் கனமாக இருப்பது போல் தெரிகிறது.", q: "இப்போது உங்கள் மனதில் அதிகம் இருப்பது எது?" },
  te: { ack: "చెప్పినందుకు ధన్యవాదాలు. ఇది నిజంగా చాలా భారంగా అనిపిస్తోంది.", q: "ఇప్పుడు మీ మనసుపై అత్యధికంగా ఏముంది?" },
  ml: { ack: "പറഞ്ഞതിന് നന്ദി. ഇത് ശരിക്കും വളരെ ഭാരമുള്ളതായി തോന്നുന്നു.", q: "ഇപ്പോൾ നിങ്ങളുടെ മനസ്സിൽ ഏറ്റവും കൂടുതൽ എന്താണ്?" },
};

function demoReply(messages: ChatTurn[], opts: { style: SupportStyle; language: LanguageCode; category?: Category }): string {
  const lastUser = [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
  const t = lastUser.toLowerCase();
  const d = DEMO[opts.language] ?? DEMO.en;
  const isEn = opts.language === "en";

  if (/(exam|assignment|study|class|marks|result)/.test(t) && isEn) {
    return opts.style === "listen"
      ? `${d.ack} Exams and deadlines together can feel relentless. ${d.q}`
      : `It sounds like your assignments and exams are piling up — no wonder it feels overwhelming. If it helps, we could break one task into a tiny first step together. ${d.q}`;
  }
  if (/(deadline|boss|work|office|burnout|manager)/.test(t) && isEn) {
    return opts.style === "suggestions"
      ? `Work pressure that never switches off is exhausting. One small option: pick the single most urgent thing and give it 15 focused minutes, then a real pause. Would trying that feel doable, or is something else underneath?`
      : `${d.ack} Work can follow you home in your head even after the day ends. ${d.q}`;
  }
  if (/(lonely|alone|no one|friend)/.test(t) && isEn) {
    return `Feeling lonely, especially when everyone around you seems busy with their own lives, is a very human kind of heavy. You don't have to figure out the whole social picture tonight. ${d.q}`;
  }
  if (/(tired|sleep|exhausted|insomnia)/.test(t) && isEn) {
    return `Being tired all the time makes everything else harder — thoughts loop more, patience runs thin. Rest isn't a reward you have to earn. ${d.q}`;
  }
  if (opts.style === "relax" && isEn) {
    return `Let's take this slowly together. If it feels okay, breathe in gently through your nose for a count of four… and out for a count of six. No holding, no pressure — and if breathing exercises feel uncomfortable, we can simply notice five things you can see instead. Tell me when you're ready, or say "skip".`;
  }
  if (opts.style === "cheerful" && isEn) {
    return `Hey — I hear you, and honestly, getting through a hard day is already quietly impressive. No forced cheer here, promise. ${d.q} (Tiny note: I'm an AI buddy, not a real friend — but I'm glad you're talking.)`;
  }
  if (opts.style === "suggestions" && isEn) {
    return `${d.ack} A couple of small options, only if they feel useful: write down the one thing circling your mind most, then take a short walk or a glass of water before deciding anything. ${d.q}`;
  }
  // Listen / generic in any language
  return `${d.ack} ${d.q}`;
}

/** Build provider from env. Returns null when nothing is configured. */
export function providerFromEnv(demoRequested: boolean, opts: { style: SupportStyle; language: LanguageCode; category?: Category }): AIProvider | null {
  const provider = (process.env.AI_PROVIDER || "").toLowerCase();
  const allowDemo = process.env.ALLOW_DEMO === "true" || provider === "demo";
  if (demoRequested && allowDemo) return new DemoProvider(opts);
  if (provider === "gemini" && process.env.GEMINI_API_KEY) return new GeminiProvider(process.env.GEMINI_API_KEY, process.env.AI_MODEL || "gemini-3.8-flash");
  if (provider === "openai" && process.env.OPENAI_API_KEY) return new OpenAIProvider(process.env.OPENAI_API_KEY, process.env.AI_MODEL || "gpt-4o-mini");
  if (provider === "ollama") return new OllamaProvider(process.env.OLLAMA_BASE_URL || "http://localhost:11434", process.env.AI_MODEL || process.env.OLLAMA_MODEL || "llama3.1");
  if (provider === "demo" && allowDemo) return new DemoProvider(opts);
  return null;
}
export function demoAllowed(): boolean {
  const provider = (process.env.AI_PROVIDER || "").toLowerCase();
  return process.env.ALLOW_DEMO === "true" || provider === "demo";
}
