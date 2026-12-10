import { describe, it, expect } from "vitest";
import { assessSafety, crisisResponse, emergencyResources } from "@/lib/safety";

describe("safety screening", () => {
  it("detects explicit English self-harm intent as high", () => {
    expect(assessSafety("I want to kill myself").level).toBe("high");
    expect(assessSafety("I have been thinking about suicide").level).toBe("high");
  });
  it("detects Hindi, Kannada, Tamil, Telugu, Malayalam and mixed-language crisis phrases", () => {
    expect(assessSafety("मैं आत्महत्या करना चाहता हूँ").level).toBe("high");
    expect(assessSafety("ನನಗೆ ಸಾಯಬೇಕು ಎಂದು ಅನಿಸುತ್ತಿದೆ").level).toBe("high");
    expect(assessSafety("எனக்கு தற்கொலை செய்ய வேண்டும் போல் இருக்கிறது").level).toBe("high");
    expect(assessSafety("నాకు ఆత్మహత్య చేసుకోవాలనిపిస్తోంది").level).toBe("high");
    expect(assessSafety("എനിക്ക് മരിക്കണം എന്ന് തോന്നുന്നു").level).toBe("high");
    expect(assessSafety("yaar, marna chahta hoon main").level).toBe("high"); // Hinglish
  });
  it("detects hopelessness / unsafe contexts as moderate, not high", () => {
    expect(assessSafety("I feel completely hopeless and there is no way out").level).toBe("moderate");
    expect(assessSafety("I am not safe at home, he hits me").level).toBe("moderate");
  });
  it("does not flag ordinary stress as crisis", () => {
    const r = assessSafety("I am stressed about my exam tomorrow and feel tired");
    expect(r.level).toBe("low");
    expect(assessSafety("Just killing time before my lecture").level).not.toBe("high");
    expect(assessSafety("Work was fine today, I cooked dinner").level).toBe("none");
  });
  it("crisis response uses only bundled verified numbers (14416 / 1800-891-4416 / 112)", () => {
    for (const lang of ["en", "hi", "kn", "ta", "te", "ml"]) {
      const text = crisisResponse(lang);
      expect(text).toContain("14416");
      expect(text).toContain("1800-891-4416");
      expect(text).toContain("112");
    }
    const data = emergencyResources();
    const numbers = data.resources.flatMap((r) => r.phones.map((p) => p.number));
    expect(numbers).toEqual(expect.arrayContaining(["14416", "1800-891-4416", "112"]));
    for (const r of data.resources) {
      expect(r.website).toMatch(/^https:\/\//);
      expect(r.last_verified).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(r.source.length).toBeGreaterThan(10);
    }
  });
});
