import { z } from "zod";

export const languageSchema = z.enum(["en", "hi", "kn", "ta", "te", "ml"]);
export const categorySchema = z.enum(["student", "professional", "personal"]);
export const supportStyleSchema = z.enum(["suggestions", "listen", "relax", "cheerful"]);

export const registerSchema = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.string().trim().email().max(254),
  password: z.string().min(8).max(200),
  confirmPassword: z.string().min(1).max(200),
}).refine((d) => d.password === d.confirmPassword, { message: "Passwords do not match.", path: ["confirmPassword"] });

export const loginSchema = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(200) });

export const chatMessageSchema = z.object({
  role: z.enum(["user", "assistant", "system"]),
  content: z.string().max(8000),
});
export const chatSchema = z.object({
  message: z.string().trim().min(1).max(4000),
  conversationId: z.string().uuid().optional().nullable(),
  supportStyle: supportStyleSchema,
  language: languageSchema,
  category: categorySchema.optional(),
  history: z.array(chatMessageSchema).max(40).optional().default([]),
  demo: z.boolean().optional().default(false),
  saveHistory: z.boolean().optional(),
});

export const createConversationSchema = z.object({
  title: z.string().trim().max(120).optional(),
  supportStyle: supportStyleSchema.optional().default("listen"),
  language: languageSchema.optional().default("en"),
});
export const updateConversationSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  supportStyle: supportStyleSchema.optional(),
  language: languageSchema.optional(),
  ended: z.boolean().optional(),
});
export const profileSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  category: categorySchema.optional(),
  preferredLanguage: languageSchema.optional(),
  preferredSupportStyle: supportStyleSchema.optional(),
  theme: z.enum(["light", "dark", "system"]).optional(),
});
export const preferencesSchema = z.object({
  saveChatHistory: z.boolean().optional(),
  voiceEnabled: z.boolean().optional(),
  automaticVoicePlayback: z.boolean().optional(),
  voiceSpeed: z.number().min(0.5).max(2).optional(),
  theme: z.enum(["light", "dark", "system"]).optional(),
  reducedMotion: z.boolean().optional(),
  dataRetentionPreference: z.enum(["until_deleted", "30_days", "90_days"]).optional(),
});
export const feedbackSchema = z.object({
  conversationId: z.string().uuid().optional().nullable(),
  helpfulness: z.enum(["yes", "no"]).optional().nullable(),
  comment: z.string().max(1000).optional().nullable(),
});
export const checkinSchema = z.object({
  conversationId: z.string().uuid().optional().nullable(),
  stage: z.enum(["start", "end"]),
  feeling: z.enum(["much_better", "a_little_better", "about_same", "a_little_worse", "much_worse", "prefer_not_to_say", "calm", "okay", "stressed", "low", "anxious", "tired", "overwhelmed"]),
});
export const consentSchema = z.object({
  consentType: z.enum(["save_conversation_history", "cloud_storage", "feedback", "guest_transfer"]),
  granted: z.boolean(),
  version: z.string().max(20).optional(),
});
export const guestTransferSchema = z.object({
  guestId: z.string().min(1).max(100),
  conversationIds: z.array(z.string().uuid()).max(50),
});

/** In-memory sliding-window rate limiter (single-instance local mode). */
const buckets = new Map<string, number[]>();
export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const arr = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  if (arr.length >= limit) { buckets.set(key, arr); return false; }
  arr.push(now); buckets.set(key, arr);
  return true;
}
export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  return fwd ? fwd.split(",")[0].trim() : "local";
}
