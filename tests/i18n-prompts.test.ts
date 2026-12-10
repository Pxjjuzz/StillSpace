import { describe, it, expect } from "vitest";
import en from "@/messages/en.json";
import hi from "@/messages/hi.json";
import kn from "@/messages/kn.json";
import ta from "@/messages/ta.json";
import te from "@/messages/te.json";
import ml from "@/messages/ml.json";
import fs from "fs";
import path from "path";
import { PromptBuilder } from "@/lib/ai/prompts";
import { DemoProvider } from "@/lib/ai/providers";

function flatKeys(obj: unknown, prefix = ""): string[] {
  if (!obj || typeof obj !== "object") return [prefix];
  return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) =>
    typeof v === "object" && v !== null ? flatKeys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}

describe("i18n completeness", () => {
  const enKeys = flatKeys(en).sort();
  const others: Record<string, unknown> = { hi, kn, ta, te, ml };
  for (const [code, msgs] of Object.entries(others)) {
    it(`${code}.json has exactly the same keys as en.json`, () => {
      expect(flatKeys(msgs).sort()).toEqual(enKeys);
    });
    it(`${code}.json has no empty translations`, () => {
      const walk = (o: unknown): string[] => typeof o === "string" ? [o] : Object.values(o as Record<string, unknown>).flatMap(walk);
      for (const v of walk(msgs)) expect(v.trim().length).toBeGreaterThan(0);
    });
  }
  it("exactly six languages are configured", () => {
    const files = fs.readdirSync(path.join(process.cwd(), "messages")).filter((f) => f.endsWith(".json")).sort();
    expect(files).toEqual(["en.json", "hi.json", "kn.json", "ml.json", "ta.json", "te.json"]);
  });
});

describe("prompt construction", () => {
  const builder = new PromptBuilder();
  it("four styles produce genuinely different instructions", () => {
    const texts = (["suggestions", "listen", "relax", "cheerful"] as const).map(
      (style) => builder.build({ style, language: "en", safetyLevel: "none", history: [] })[0].content,
    );
    expect(new Set(texts).size).toBe(4);
    expect(texts[1]).toContain("JUST LISTEN");
    expect(texts[2]).toContain("NO breath holding");
    expect(texts[3]).toContain("drop humour");
  });
  it("safety override beats cheerful humour on high risk, in every language", () => {
    for (const language of ["en", "hi", "kn", "ta", "te", "ml"] as const) {
      const system = builder.build({ style: "cheerful", language, safetyLevel: "high", history: [] })[0].content;
      expect(system).toContain("SAFETY OVERRIDE");
      expect(system).toContain("Never invent phone numbers");
    }
  });
  it("demo provider produces style-aware local replies (clearly a demo)", async () => {
    const provider = new DemoProvider({ style: "listen", language: "en" });
    let out = "";
    for await (const chunk of provider.stream([{ role: "user", content: "I am so stressed about my exam" }], new AbortController().signal)) out += chunk;
    expect(out.length).toBeGreaterThan(20);
    expect(provider.isDemo).toBe(true);
  });
});
