import { NextRequest } from "next/server";
import { chatSchema, rateLimit, clientIp } from "@/lib/validation/schemas";
import { userIdFromRequest, guestIdFromRequest } from "@/lib/auth/session";
import { ConversationRepository, MessageRepository, ProfileRepository, PreferencesRepository } from "@/lib/database/repositories";
import { PromptBuilder, ConversationContextManager, type ChatTurn } from "@/lib/ai/prompts";
import { providerFromEnv, demoAllowed, ProviderError } from "@/lib/ai/providers";
import { assessSafety, crisisResponse } from "@/lib/safety";
import { fail, firstZodError, safeLog } from "@/lib/api";
import { databaseMode } from "@/lib/database/db";
import type { Category } from "@/lib/core";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sse(obj: unknown): Uint8Array {
  return new TextEncoder().encode(`data: ${JSON.stringify(obj)}\n\n`);
}

export async function POST(req: NextRequest) {
  const userId = userIdFromRequest(req);
  const guestId = userId ? null : guestIdFromRequest(req);
  if (!rateLimit(`chat:${userId ?? guestId ?? clientIp(req)}`, 30, 60_000)) return fail("You're sending messages very quickly. Please pause a moment.", 429);

  let body: unknown;
  try { body = await req.json(); } catch { return fail("Invalid request body.", 400); }
  const parsed = chatSchema.safeParse(body);
  if (!parsed.success) return fail(firstZodError(parsed.error), 422);
  const { message, conversationId, supportStyle, language, history, demo } = parsed.data;

  // --- Determine persistence: messages are stored ONLY when history saving is enabled. ---
  let saveHistory = false;
  let category = parsed.data.category;
  if (parsed.data.saveHistory !== undefined) saveHistory = parsed.data.saveHistory;
  else if (userId) saveHistory = !!PreferencesRepository.ensure(userId).saveChatHistory;
  if (userId && !category) {
    const p = ProfileRepository.ensure(userId);
    category = (p.category as Category) || undefined;
  }

  let conversation = conversationId ? ConversationRepository.ownedBy(conversationId, userId, guestId) : undefined;
  if (conversationId && !conversation) return fail("Conversation not found.", 404);
  if (saveHistory && !conversation) {
    conversation = ConversationRepository.create({ userId, guestId, supportStyle, language, title: message.slice(0, 60) });
  }
  if (conversation && saveHistory) {
    ConversationRepository.update(conversation.id, { supportStyle, language });
  }

  // --- Safety first: high-risk turns get a bundled, verified-resource response (never AI-invented numbers). ---
  const recentUser = history.filter((h) => h.role === "user").slice(-2).map((h) => h.content);
  const safety = assessSafety(message, recentUser);
  const isCrisis = safety.level === "high";

  const provider = providerFromEnv(!!demo, { style: supportStyle, language, category });
  if (!isCrisis && !provider) {
    return fail("No AI provider is configured. Add an AI_PROVIDER and API key (see aisetup.txt), or try the clearly-labelled demo mode.", 503, "setup_required");
  }

  const historyTurns: ChatTurn[] = conversation && saveHistory
    ? [...MessageRepository.list(conversation.id).map((m) => ({ role: m.role as ChatTurn["role"], content: m.content })), { role: "user", content: message }]
    : [...new ConversationContextManager().trim(history.filter((h) => h.role !== "system") as ChatTurn[]), { role: "user", content: message }];

  const prompts = new PromptBuilder().build({ category, style: supportStyle, language, safetyLevel: safety.level, history: historyTurns });

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60_000);
  req.signal?.addEventListener("abort", () => controller.abort());

  let fullText = "";
  const wasSavedId = conversation?.id;
  const stream = new ReadableStream<Uint8Array>({
    async start(ctrl) {
      const send = (obj: unknown) => { try { ctrl.enqueue(sse(obj)); } catch { /* client gone */ } };
      send({ type: "meta", demo: provider?.isDemo ?? false, crisis: isCrisis, conversationId: wasSavedId ?? null, provider: provider?.name ?? "safety-template", safetyLevel: safety.level });
      try {
        if (isCrisis) {
          const text = crisisResponse(language);
          for (const chunk of text.match(/.{1,90}(?=\s|$)/gs) ?? [text]) {
            if (controller.signal.aborted) break;
            fullText += chunk;
            send({ type: "delta", text: chunk });
            await new Promise((r) => setTimeout(r, 12));
          }
        } else if (provider) {
          for await (const chunk of provider.stream(prompts, controller.signal)) {
            if (controller.signal.aborted) break;
            fullText += chunk;
            send({ type: "delta", text: chunk });
          }
        }
        if (saveHistory && wasSavedId && fullText.trim()) {
          MessageRepository.add(wasSavedId, "user", message, supportStyle, language);
          MessageRepository.add(wasSavedId, "assistant", fullText.trim(), supportStyle, language);
        }
        send({ type: "done" });
      } catch (e) {
        const aborted = controller.signal.aborted;
        const detail = e instanceof ProviderError ? e.message : null;
        safeLog("chat_stream_error", { route: "chat", provider: provider?.name, hasUser: !!userId, hasGuest: !!guestId, level: safety.level, status: e instanceof ProviderError ? e.status : undefined });
        send({ type: "error", message: aborted ? "The response was stopped or timed out." : detail ?? "The AI provider could not complete that response. Please try again." });
      } finally {
        clearTimeout(timeout);
        try { ctrl.close(); } catch { /* already closed */ }
      }
    },
    cancel() { controller.abort(); clearTimeout(timeout); },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-StillSpace-Mode": databaseMode(),
      "X-Demo-Allowed": demoAllowed() ? "1" : "0",
    },
  });
}
