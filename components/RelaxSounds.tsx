"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Bird, CloudRain, Droplets, Moon, Music, Play, Square, Waves, Wind, type LucideIcon } from "lucide-react";
import { useStore } from "@/lib/store";
import { cn, btnGhost } from "@/lib/utils";

type SoundId = "rain" | "ocean" | "wind" | "stream" | "birds" | "crickets" | "music";

const SOUNDS: Array<{ id: SoundId; Icon: LucideIcon }> = [
  { id: "rain", Icon: CloudRain },
  { id: "ocean", Icon: Waves },
  { id: "wind", Icon: Wind },
  { id: "stream", Icon: Droplets },
  { id: "birds", Icon: Bird },
  { id: "crickets", Icon: Moon },
  { id: "music", Icon: Music },
];

const SLEEP_OPTIONS = [0, 15, 30, 60] as const;
type SleepMinutes = (typeof SLEEP_OPTIONS)[number];

interface Voice {
  gain: GainNode;
  nodes: AudioNode[];
  stoppables: Array<{ stop: () => void }>;
  timers: number[];
}

const FADE_IN_SEC = 1.8;
const FADE_OUT_SEC = 1.4;
const SLEEP_FADE_SEC = 30;

function scale(v: number): number {
  const x = Math.min(100, Math.max(0, v)) / 100;
  return x * x * 0.9;
}

function noiseBuffer(ctx: AudioContext, pink: boolean, seconds = 3): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  if (!pink) {
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  } else {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
    }
  }
  return buf;
}

class VoiceBuilder {
  readonly nodes: AudioNode[] = [];
  readonly stoppables: Array<{ stop: () => void }> = [];
  readonly timers: number[] = [];

  constructor(private ctx: AudioContext, private out: GainNode) {}

  track<T extends AudioNode>(node: T): T {
    this.nodes.push(node);
    return node;
  }

  noise(pink: boolean, chain: AudioNode, offset = 0): AudioBufferSourceNode {
    const src = this.ctx.createBufferSource();
    src.buffer = noiseBuffer(this.ctx, pink);
    src.loop = true;
    src.connect(chain);
    src.start(0, offset);
    this.stoppables.push(src);
    this.nodes.push(src);
    return src;
  }

  filter(type: BiquadFilterType, frequency: number, q = 0.8): BiquadFilterNode {
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = frequency;
    f.Q.value = q;
    this.nodes.push(f);
    return f;
  }

  gain(value: number, connectTo: AudioNode = this.out): GainNode {
    const g = this.ctx.createGain();
    g.gain.value = value;
    g.connect(connectTo);
    this.nodes.push(g);
    return g;
  }

  lfo(freq: number, amount: number, param: AudioParam): OscillatorNode {
    const osc = this.ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.value = amount;
    osc.connect(g);
    g.connect(param);
    osc.start();
    this.stoppables.push(osc);
    this.nodes.push(osc, g);
    return osc;
  }

  osc(type: OscillatorType, frequency: number, connectTo: AudioNode): OscillatorNode {
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    osc.connect(connectTo);
    osc.start();
    this.stoppables.push(osc);
    this.nodes.push(osc);
    return osc;
  }

  pan(value: number, connectTo: AudioNode): AudioNode {
    if (typeof this.ctx.createStereoPanner !== "function") {
      connectTo.connect(this.out);
      return this.out;
    }
    const p = this.ctx.createStereoPanner();
    p.pan.value = value;
    p.connect(connectTo);
    this.nodes.push(p);
    return p;
  }

  after(ms: number, fn: () => void): void {
    const id = window.setTimeout(fn, ms);
    this.timers.push(id);
  }
}

function buildVoice(ctx: AudioContext, id: SoundId, out: GainNode): Voice {
  const b = new VoiceBuilder(ctx, out);

  if (id === "rain") {
    const lp = b.filter("lowpass", 1300, 0.4);
    const g = b.gain(0.85);
    lp.connect(g);
    b.noise(true, lp);
    const bp = b.filter("bandpass", 3200, 0.6);
    const patter = b.gain(0.12);
    bp.connect(patter);
    b.noise(false, bp, 1.3);
    b.lfo(0.13, 0.08, g.gain);
  } else if (id === "ocean") {
    const lp = b.filter("lowpass", 560, 0.5);
    const swell = b.gain(0.55);
    lp.connect(swell);
    b.noise(true, lp);
    b.lfo(0.09, 0.34, swell.gain);
    b.lfo(0.07, 240, lp.frequency);
  } else if (id === "wind") {
    const bp = b.filter("bandpass", 520, 1.1);
    const g = b.gain(0.7);
    bp.connect(g);
    b.noise(true, bp);
    b.lfo(0.05, 260, bp.frequency);
    b.lfo(0.11, 0.22, g.gain);
  } else if (id === "stream") {
    const bp = b.filter("bandpass", 1700, 0.7);
    const g = b.gain(0.5);
    bp.connect(g);
    b.noise(false, bp);
    const bp2 = b.filter("bandpass", 2800, 1);
    const g2 = b.gain(0.16);
    bp2.connect(g2);
    b.noise(false, bp2, 0.7);
    b.lfo(0.4, 500, bp2.frequency);
    b.lfo(2.1, 0.05, g.gain);
  } else if (id === "birds") {
    const bed = b.filter("lowpass", 400, 0.4);
    b.gain(0.05, bed);
    bed.connect(out);
    b.noise(true, bed);
    const chirp = () => {
      const now = ctx.currentTime + 0.02;
      const count = 2 + Math.floor(Math.random() * 4);
      const base = 2400 + Math.random() * 1400;
      const g = b.gain(0, b.pan(Math.random() * 1.2 - 0.6, out));
      g.gain.setValueAtTime(0, now);
      let at = now;
      for (let i = 0; i < count; i++) {
        const dur = 0.07 + Math.random() * 0.12;
        const osc = ctx.createOscillator();
        osc.type = "sine";
        const f0 = base * (0.9 + Math.random() * 0.25);
        osc.frequency.setValueAtTime(f0, at);
        osc.frequency.exponentialRampToValueAtTime(f0 * (0.75 + Math.random() * 0.5), at + dur);
        const og = ctx.createGain();
        og.gain.setValueAtTime(0, at);
        og.gain.linearRampToValueAtTime(0.16 + Math.random() * 0.1, at + 0.02);
        og.gain.linearRampToValueAtTime(0, at + dur);
        osc.connect(og);
        og.connect(g);
        osc.start(at);
        osc.stop(at + dur + 0.05);
        b.stoppables.push(osc);
        b.nodes.push(osc, og);
        at += dur + 0.03 + Math.random() * 0.08;
      }
      g.gain.setValueAtTime(0.9, now);
      b.after(1600 + Math.random() * 4500, chirp);
    };
    b.after(400 + Math.random() * 1200, chirp);
  } else if (id === "crickets") {
    const bed = b.filter("lowpass", 300, 0.4);
    b.gain(0.04, bed);
    bed.connect(out);
    b.noise(true, bed);
    const carrier = b.gain(0.11);
    b.osc("sine", 4250, carrier);
    b.osc("sine", 4650, carrier);
    b.lfo(13, 0.05, carrier.gain);
    b.lfo(0.09, 0.035, carrier.gain);
  } else {
    const lp = b.filter("lowpass", 900, 0.4);
    lp.connect(out);
    const padGain = b.gain(1, lp);
    [130.81, 196.0, 246.94, 329.63].forEach((freq, i) => {
      const g = b.gain(0.055 - i * 0.004, padGain);
      const osc = b.osc(i % 2 ? "sine" : "triangle", freq, g);
      osc.detune.value = (i - 1.5) * 2;
    });
    b.lfo(0.06, 180, lp.frequency);
    const notes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const chime = () => {
      const now = ctx.currentTime + 0.02;
      const freq = notes[Math.floor(Math.random() * notes.length)];
      const g = b.gain(0, out);
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 4);
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq;
      osc.connect(g);
      osc.start(now);
      osc.stop(now + 4.1);
      const harm = ctx.createOscillator();
      harm.type = "sine";
      harm.frequency.value = freq * 2;
      const hg = ctx.createGain();
      hg.gain.value = 0.25;
      harm.connect(hg);
      hg.connect(g);
      harm.start(now);
      harm.stop(now + 4.1);
      b.stoppables.push(osc, harm);
      b.nodes.push(osc, harm, hg);
      b.after(7000 + Math.random() * 11000, chime);
    };
    b.after(2500 + Math.random() * 4000, chime);
  }

  return { gain: out, nodes: b.nodes, stoppables: b.stoppables, timers: b.timers };
}

export function RelaxSounds() {
  const { t, reducedMotion } = useStore();
  const [playing, setPlaying] = useState<Record<SoundId, boolean>>({
    rain: false, ocean: false, wind: false, stream: false, birds: false, crickets: false, music: false,
  });
  const [volumes, setVolumes] = useState<Record<SoundId, number>>({
    rain: 70, ocean: 70, wind: 65, stream: 65, birds: 65, crickets: 60, music: 65,
  });
  const [master, setMaster] = useState(80);
  const [sleep, setSleep] = useState<SleepMinutes>(0);
  const [remainingSec, setRemainingSec] = useState<number | null>(null);

  const ctxRef = useRef<AudioContext | null>(null);
  const masterRef = useRef<GainNode | null>(null);
  const voicesRef = useRef(new Map<SoundId, Voice>());
  const masterVolRef = useRef(80);
  const sleepTimersRef = useRef<number[]>([]);
  const sleepEndRef = useRef<number | null>(null);
  const fadingRef = useRef(false);

  const ensureContext = useCallback((): boolean => {
    try {
      if (!ctxRef.current) {
        const Ctor = window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return false;
        const ctx = new Ctor();
        const masterGain = ctx.createGain();
        masterGain.gain.value = scale(masterVolRef.current);
        masterGain.connect(ctx.destination);
        ctxRef.current = ctx;
        masterRef.current = masterGain;
      }
      if (ctxRef.current.state === "suspended") void ctxRef.current.resume();
      return true;
    } catch {
      return false;
    }
  }, []);

  const teardownVoice = useCallback((voice: Voice) => {
    voice.timers.forEach((id) => window.clearTimeout(id));
    voice.stoppables.forEach((s) => { try { s.stop(); } catch { /* already stopped */ } });
    voice.nodes.forEach((n) => { try { n.disconnect(); } catch { /* ignore */ } });
  }, []);

  const stopVoice = useCallback((id: SoundId, fadeSec = FADE_OUT_SEC) => {
    const voice = voicesRef.current.get(id);
    if (!voice) return;
    voicesRef.current.delete(id);
    setPlaying((p) => ({ ...p, [id]: false }));
    const ctx = ctxRef.current;
    if (!ctx) { teardownVoice(voice); return; }
    const now = ctx.currentTime;
    try {
      voice.gain.gain.cancelScheduledValues(now);
      voice.gain.gain.setValueAtTime(Math.max(voice.gain.gain.value, 0.0001), now);
      voice.gain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
    } catch { /* fall through to teardown */ }
    const timer = window.setTimeout(() => teardownVoice(voice), (fadeSec + 0.15) * 1000);
    voice.timers.push(timer);
  }, [teardownVoice]);

  const clearSleepTimers = useCallback(() => {
    sleepTimersRef.current.forEach((id) => window.clearTimeout(id));
    sleepTimersRef.current = [];
    sleepEndRef.current = null;
    setRemainingSec(null);
  }, []);

  const restoreMaster = useCallback(() => {
    const ctx = ctxRef.current;
    const mg = masterRef.current;
    if (!ctx || !mg || !fadingRef.current) return;
    fadingRef.current = false;
    const now = ctx.currentTime;
    try {
      mg.gain.cancelScheduledValues(now);
      mg.gain.setValueAtTime(Math.max(mg.gain.value, 0.0001), now);
      mg.gain.linearRampToValueAtTime(Math.max(scale(masterVolRef.current), 0.0001), now + 1);
    } catch { /* ignore */ }
  }, []);

  const stopAll = useCallback((fadeSec = FADE_OUT_SEC) => {
    clearSleepTimers();
    setSleep(0);
    restoreMaster();
    [...voicesRef.current.keys()].forEach((id) => stopVoice(id, fadeSec));
  }, [clearSleepTimers, restoreMaster, stopVoice]);

  const startSound = useCallback((id: SoundId) => {
    if (voicesRef.current.has(id)) return;
    if (!ensureContext()) return;
    const ctx = ctxRef.current!;
    const gain = ctx.createGain();
    gain.gain.value = 0.0001;
    gain.connect(masterRef.current!);
    const voice = buildVoice(ctx, id, gain);
    voicesRef.current.set(id, voice);
    setPlaying((p) => ({ ...p, [id]: true }));
    const now = ctx.currentTime;
    gain.gain.linearRampToValueAtTime(Math.max(scale(volumes[id]), 0.0001), now + FADE_IN_SEC);
  }, [ensureContext, volumes]);

  const toggle = useCallback((id: SoundId) => {
    if (voicesRef.current.has(id)) stopVoice(id);
    else startSound(id);
  }, [startSound, stopVoice]);

  const setVolume = useCallback((id: SoundId, v: number) => {
    setVolumes((prev) => ({ ...prev, [id]: v }));
    const voice = voicesRef.current.get(id);
    const ctx = ctxRef.current;
    if (voice && ctx) {
      voice.gain.gain.setTargetAtTime(Math.max(scale(v), 0.0001), ctx.currentTime, 0.08);
    }
  }, []);

  const setMasterVolume = useCallback((v: number) => {
    setMaster(v);
    masterVolRef.current = v;
    const ctx = ctxRef.current;
    if (ctx && masterRef.current && !fadingRef.current) {
      masterRef.current.gain.setTargetAtTime(Math.max(scale(v), 0.0001), ctx.currentTime, 0.08);
    }
  }, []);

  const applySleep = useCallback((mins: SleepMinutes) => {
    clearSleepTimers();
    restoreMaster();
    setSleep(mins);
    if (mins === 0) return;
    const totalMs = mins * 60 * 1000;
    sleepEndRef.current = Date.now() + totalMs;
    setRemainingSec(mins * 60);
    const tick = window.setInterval(() => {
      if (sleepEndRef.current == null) { window.clearInterval(tick); return; }
      setRemainingSec(Math.max(0, Math.ceil((sleepEndRef.current - Date.now()) / 1000)));
    }, 1000);
    sleepTimersRef.current.push(tick);
    const fadeAt = window.setTimeout(() => {
      const ctx = ctxRef.current;
      const mg = masterRef.current;
      if (!ctx || !mg) return;
      fadingRef.current = true;
      const now = ctx.currentTime;
      try {
        mg.gain.cancelScheduledValues(now);
        mg.gain.setValueAtTime(Math.max(mg.gain.value, 0.0001), now);
        mg.gain.linearRampToValueAtTime(0.0001, now + SLEEP_FADE_SEC);
      } catch { /* ignore */ }
    }, totalMs - SLEEP_FADE_SEC * 1000);
    const endAt = window.setTimeout(() => {
      fadingRef.current = false;
      clearSleepTimers();
      setSleep(0);
      [...voicesRef.current.keys()].forEach((id) => stopVoice(id, 0.2));
      const ctx = ctxRef.current;
      const mg = masterRef.current;
      if (ctx && mg) {
        const now = ctx.currentTime;
        try {
          mg.gain.cancelScheduledValues(now);
          mg.gain.linearRampToValueAtTime(Math.max(scale(masterVolRef.current), 0.0001), now + 0.5);
        } catch { /* ignore */ }
      }
    }, totalMs);
    sleepTimersRef.current.push(fadeAt, endAt);
  }, [clearSleepTimers, restoreMaster, stopVoice]);

  // Stop all audio when leaving the page / unmounting this tab.
  useEffect(() => {
    const voices = voicesRef.current;
    return () => {
      sleepTimersRef.current.forEach((id) => { window.clearTimeout(id); window.clearInterval(id); });
      sleepTimersRef.current = [];
      voices.forEach((voice) => teardownVoice(voice));
      voices.clear();
      try { masterRef.current?.disconnect(); } catch { /* ignore */ }
      if (ctxRef.current && ctxRef.current.state !== "closed") void ctxRef.current.close().catch(() => {});
      ctxRef.current = null;
      masterRef.current = null;
    };
  }, [teardownVoice]);

  const anyPlaying = SOUNDS.some((s) => playing[s.id]);
  const remainingMins = remainingSec == null ? null : Math.max(1, Math.ceil(remainingSec / 60));

  return (
    <section aria-labelledby="relax-sounds-title" className="rounded-2xl border border-line bg-surface p-5 sm:p-6 shadow-soft">
      <h3 id="relax-sounds-title" className="font-serif-display text-xl">{t("relax.sounds")}</h3>
      <p className="text-sm text-muted mt-1">{t("relax.soundsDesc")}</p>

      <ul className="mt-5 grid gap-3 sm:grid-cols-2">
        {SOUNDS.map(({ id, Icon }) => {
          const name = t(`relax.sound${id[0].toUpperCase()}${id.slice(1)}`);
          const isPlaying = playing[id];
          const sliderId = `relax-sound-vol-${id}`;
          return (
            <li key={id} className={cn("rounded-xl border border-line bg-surface2/50 p-4", isPlaying && "border-accent bg-accent-soft/60")}>
              <div className="flex items-center gap-3">
                <span className="text-accent shrink-0" aria-hidden>
                  <Icon size={22} />
                </span>
                <span className="font-semibold flex-1 min-w-0">{name}</span>
                {isPlaying && <span className="w-2 h-2 rounded-full bg-accent motion-safe:animate-pulse shrink-0" aria-hidden />}
                <button
                  type="button"
                  aria-pressed={isPlaying}
                  aria-label={t(isPlaying ? "relax.stopSound" : "relax.playSound", { name })}
                  onClick={() => toggle(id)}
                  className={cn(
                    "inline-flex items-center gap-2 rounded-full border px-4 min-h-[44px] text-sm font-bold shrink-0 transition",
                    isPlaying ? "bg-accent text-white dark:text-[#111714] border-accent" : "border-line bg-surface hover:border-accent"
                  )}
                >
                  {isPlaying ? <Square size={15} aria-hidden /> : <Play size={16} aria-hidden />}
                  {t(isPlaying ? "relax.stopSound" : "relax.playSound", { name })}
                </button>
              </div>
              <div className="mt-2 flex items-center gap-3">
                <label htmlFor={sliderId} className="sr-only">{t("relax.volumeFor", { name })}</label>
                <input
                  id={sliderId}
                  type="range"
                  min={0}
                  max={100}
                  value={volumes[id]}
                  aria-label={t("relax.volumeFor", { name })}
                  onChange={(e) => setVolume(id, Number(e.target.value))}
                  className="flex-1 min-w-0 h-11 cursor-pointer"
                  style={{ accentColor: "var(--accent)" }}
                />
                <span className="text-xs text-muted w-9 text-right tabular-nums" aria-hidden>{volumes[id]}%</span>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="mt-6 border-t border-line pt-5 flex flex-col gap-5 lg:flex-row lg:items-end">
        <div className="flex-1 min-w-0">
          <label htmlFor="relax-master-vol" className="block text-sm font-semibold mb-1">
            {t("relax.masterVolume")}
          </label>
          <div className="flex items-center gap-3">
            <input
              id="relax-master-vol"
              type="range"
              min={0}
              max={100}
              value={master}
              onChange={(e) => setMasterVolume(Number(e.target.value))}
              className="flex-1 min-w-0 h-11 cursor-pointer"
              style={{ accentColor: "var(--accent)" }}
            />
            <span className="text-xs text-muted w-9 text-right tabular-nums" aria-hidden>{master}%</span>
          </div>
        </div>

        <div>
          <label htmlFor="relax-sleep-timer" className="block text-sm font-semibold mb-1">
            {t("relax.sleepTimer")}
          </label>
          <select
            id="relax-sleep-timer"
            value={sleep}
            onChange={(e) => applySleep(Number(e.target.value) as SleepMinutes)}
            className="w-full sm:w-auto rounded-xl border border-line bg-surface px-4 min-h-[48px] text-ink focus:border-accent"
          >
            {SLEEP_OPTIONS.map((m) => (
              <option key={m} value={m}>
                {m === 0 ? t("relax.sleepOff") : t("relax.sleepMinutes", { n: m })}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => stopAll()}
          disabled={!anyPlaying && sleep === 0}
          className={btnGhost}
        >
          <Square size={16} aria-hidden /> {t("relax.stopAll")}
        </button>
      </div>

      {sleep > 0 && remainingMins != null && (
        <p className="mt-3 text-sm text-muted" aria-live="polite">
          {t("relax.sleepEndsIn", { n: remainingMins })}
        </p>
      )}

      {reducedMotion && <span className="sr-only">{t("relax.soundsDesc")}</span>}
    </section>
  );
}
