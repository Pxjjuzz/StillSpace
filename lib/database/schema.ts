import { sqliteTable, text, integer, real, index, uniqueIndex } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  passwordHash: text("password_hash").notNull(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
}, (t) => ({ users_email_idx: uniqueIndex("users_email_idx").on(t.email) }));

export const profiles = sqliteTable("profiles", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  displayName: text("display_name").notNull().default(""),
  category: text("category").notNull().default("personal"),
  preferredLanguage: text("preferred_language").notNull().default("en"),
  preferredSupportStyle: text("preferred_support_style").notNull().default("listen"),
  theme: text("theme").notNull().default("system"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const conversations = sqliteTable("conversations", {
  id: text("id").primaryKey(),
  userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
  guestId: text("guest_id"),
  title: text("title").notNull().default("Conversation"),
  supportStyle: text("support_style").notNull().default("listen"),
  language: text("language").notNull().default("en"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
  endedAt: text("ended_at"),
}, (t) => ({ conv_user_idx: index("conv_user_idx").on(t.userId), conv_guest_idx: index("conv_guest_idx").on(t.guestId) }));

export const messages = sqliteTable("messages", {
  id: text("id").primaryKey(),
  conversationId: text("conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  content: text("content").notNull(),
  supportStyle: text("support_style").notNull().default("listen"),
  language: text("language").notNull().default("en"),
  createdAt: text("created_at").notNull(),
}, (t) => ({ msg_conv_idx: index("msg_conv_idx").on(t.conversationId) }));

export const checkins = sqliteTable("checkins", {
  id: text("id").primaryKey(),
  userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
  conversationId: text("conversation_id").references(() => conversations.id, { onDelete: "set null" }),
  stage: text("stage").notNull(),
  feeling: text("feeling").notNull(),
  createdAt: text("created_at").notNull(),
});

export const feedback = sqliteTable("feedback", {
  id: text("id").primaryKey(),
  userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
  conversationId: text("conversation_id").references(() => conversations.id, { onDelete: "set null" }),
  helpfulness: text("helpfulness"),
  optionalComment: text("optional_comment"),
  createdAt: text("created_at").notNull(),
});

export const preferences = sqliteTable("preferences", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  saveChatHistory: integer("save_chat_history").notNull().default(0),
  voiceEnabled: integer("voice_enabled").notNull().default(1),
  automaticVoicePlayback: integer("automatic_voice_playback").notNull().default(0),
  voiceSpeed: real("voice_speed").notNull().default(1),
  theme: text("theme").notNull().default("system"),
  reducedMotion: integer("reduced_motion").notNull().default(0),
  dataRetentionPreference: text("data_retention_preference").notNull().default("until_deleted"),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const consents = sqliteTable("consents", {
  id: text("id").primaryKey(),
  userId: text("user_id").references(() => users.id, { onDelete: "cascade" }),
  guestId: text("guest_id"),
  consentType: text("consent_type").notNull(),
  consentVersion: text("consent_version").notNull().default("1.0"),
  grantedAt: text("granted_at").notNull(),
  revokedAt: text("revoked_at"),
});
