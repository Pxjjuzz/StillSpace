"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { LANGUAGES } from "./core";

/* --- Speech recognition (Web Speech API) with honest unsupported states. --- */
type RecognitionCtor = new () => {
  lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void; stop: () => void; abort: () => void;
};

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition as RecognitionCtor) || (w.webkitSpeechRecognition as RecognitionCtor) || null;
}

export function useSpeechRecognition(langCode: string, onFinal: (text: string) => void, onInterim?: (text: string) => void) {
  const [supported] = useState(() => recognitionCtor() !== null);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<InstanceType<RecognitionCtor> | null>(null);
  const finalRef = useRef(onFinal); finalRef.current = onFinal;
  const interimRef = useRef(onInterim); interimRef.current = onInterim;
  const langRef = useRef(langCode); langRef.current = langCode;

  const stopFn = useCallback((cancel = false) => {
    const rec = recRef.current;
    if (rec) { try { cancel ? rec.abort() : rec.stop(); } catch { /* already stopped */ } }
    recRef.current = null; setListening(false);
  }, []);

  const start = useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor) { setError("unsupported"); return; }
    setError(null);
    let rec: InstanceType<RecognitionCtor>;
    try {
      rec = new Ctor();
      rec.lang = LANGUAGES.find((l) => l.code === langRef.current)?.locale ?? "en-IN";
      rec.interimResults = true; rec.continuous = false; rec.maxAlternatives = 1;
      rec.onresult = (e) => {
        let interim = "", finalText = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          const txt = r[0]?.transcript ?? "";
          if (r.isFinal) finalText += txt; else interim += txt;
        }
        if (interim) interimRef.current?.(interim);
        if (finalText) finalRef.current(finalText);
      };
      rec.onerror = (e) => { setError(e.error === "not-allowed" || e.error === "service-not-allowed" ? "denied" : e.error); setListening(false); };
      rec.onend = () => { setListening(false); recRef.current = null; };
      rec.start();
      recRef.current = rec;
      setListening(true);
    } catch { setError("unknown"); }
  }, []);

  useEffect(() => () => { try { recRef.current?.abort(); } catch { /* noop */ } }, []);
  return { supported, listening, error, start, stop: (cancel = false) => stopFn(cancel), cancel: () => stopFn(true), setError };
}

/* --- Speech synthesis (text-to-speech) --- */
export function pickVoice(langCode: string): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const locale = LANGUAGES.find((l) => l.code === langCode)?.locale ?? "en-IN";
  const voices = window.speechSynthesis.getVoices();
  return voices.find((v) => v.lang?.toLowerCase().startsWith(locale.toLowerCase())) ||
    voices.find((v) => v.lang?.toLowerCase().startsWith(langCode)) ||
    voices.find((v) => v.lang?.toLowerCase().startsWith("en")) || null;
}

export function speak(text: string, langCode: string, rate: number, onEnd?: () => void): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = LANGUAGES.find((l) => l.code === langCode)?.locale ?? "en-IN";
  const voice = pickVoice(langCode);
  if (voice) utter.voice = voice;
  utter.rate = Math.min(2, Math.max(0.5, rate));
  if (onEnd) { utter.onend = onEnd; utter.onerror = onEnd; }
  window.speechSynthesis.speak(utter);
  return true;
}
export function stopSpeaking() {
  if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
}
export function pauseSpeaking(paused: boolean) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  if (paused) window.speechSynthesis.pause(); else window.speechSynthesis.resume();
}
export function ttsSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}
