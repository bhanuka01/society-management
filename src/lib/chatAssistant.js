/**
 * chatAssistant.js
 *
 * Core Q&A logic layer for ADSS Portal Intelligence.
 * Invokes the Supabase Edge Function ('chat-assistant') with token-optimized
 * history trimming, and provides Admin-only helpers to read/delete saved
 * student Q&A logs from `ai_chat_logs` (protected by strict Admin RLS).
 */

import { supabase } from "../supabaseClient";

// Keep only the last 6 turns (3 exchanges) and cap long turns to optimize tokens
const MAX_HISTORY_TURNS = 6;
const MAX_TURN_CHARS = 500;

function trimHistoryForTokens(history = []) {
  const recent = history.length > MAX_HISTORY_TURNS
    ? history.slice(history.length - MAX_HISTORY_TURNS)
    : history;

  return recent
    .filter((m) => m && typeof m.text === "string" && m.text.trim())
    .map((m) => {
      let cleaned = m.text.replace(/```csv[\s\S]*?```/g, "[CSV exported]");
      if (cleaned.length > MAX_TURN_CHARS) {
        cleaned = `${cleaned.slice(0, MAX_TURN_CHARS)}…`;
      }
      return {
        role: m.role === "model" ? "model" : "user",
        text: cleaned,
      };
    });
}

/**
 * Gets a grounded, token-optimized reply from ADSS Portal Intelligence.
 */
export async function getAssistantReply(userMessage, history = [], userRole = "guest") {
  if (!userMessage || !userMessage.trim()) {
    return { success: false, error: "Message cannot be empty." };
  }

  const trimmedHistory = trimHistoryForTokens(history);

  try {
    const { data, error } = await supabase.functions.invoke("chat-assistant", {
      body: {
        userMessage: userMessage.trim(),
        history: trimmedHistory,
        userRole,
      },
    });

    if (error) {
      return {
        success: false,
        error: error.message || "Failed to communicate with AI Assistant service.",
      };
    }

    if (!data) {
      return {
        success: false,
        error: "No response received from AI Assistant service.",
      };
    }

    return data;
  } catch (err) {
    return {
      success: false,
      error: err.message || "Unexpected error connecting to AI Assistant.",
    };
  }
}

/**
 * Admin-only: Fetch saved student/user Q&A logs from `ai_chat_logs`.
 * Enforced at the database level by Supabase RLS (`public.is_admin()`).
 */
export async function fetchAiChatLogs({ roleFilter = "all", limit = 100 } = {}) {
  try {
    let query = supabase
      .from("ai_chat_logs")
      .select("id, user_id, st_id, user_name, user_email, user_role, question, answer, tools_used, model_used, prompt_tokens, output_tokens, total_tokens, created_at")
      .order("created_at", { ascending: false })
      .limit(limit);

    if (roleFilter === "students") {
      query = query.in("user_role", ["member", "guest"]);
    } else if (roleFilter === "member" || roleFilter === "guest") {
      query = query.eq("user_role", roleFilter);
    } else if (roleFilter === "staff") {
      query = query.in("user_role", ["editor", "admin"]);
    }

    const { data, error } = await query;
    if (error) {
      return { success: false, error: error.message, code: error.code, logs: [] };
    }
    return { success: true, logs: data || [] };
  } catch (err) {
    return { success: false, error: err.message || "Failed to fetch Q&A logs.", logs: [] };
  }
}

/**
 * Admin-only: Delete a single Q&A log entry by ID.
 */
export async function deleteAiChatLog(logId) {
  try {
    const { error } = await supabase.from("ai_chat_logs").delete().eq("id", logId);
    if (error) return { success: false, error: error.message };
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message || "Failed to delete log." };
  }
}
