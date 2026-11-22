import { requestChatCompletion } from "@infrastructure/ai/ollama.client.js";

import type { ChatMessage } from "@shared/types/chat-message.type.js";
import type { ChannelConversation } from "@shared/types/channel-conversation.type.js";

import { AI_HISTORY_TTL_MS, AI_HISTORY_MAX_MESSAGES } from "./conversation.constants.js";

/**
 * Chat memory per channel, in this process only: the last AI_HISTORY_MAX_MESSAGES messages,
 * dropped after AI_HISTORY_TTL_MS without activity.
 */
const conversations = new Map<string, ChannelConversation>();

function pruneExpired(now: number): void {
  for (const [channelId, conversation] of conversations) {
    if (now - conversation.lastActivityAt > AI_HISTORY_TTL_MS) {
      conversations.delete(channelId);
    }
  }
}

/** Returns undefined when the model fails. The exchange is only saved to memory on success. */
export async function generateChatReply(
  channelId: string,
  authorName: string,
  text: string,
): Promise<string | undefined> {
  const now = Date.now();
  pruneExpired(now);

  const conversation = conversations.get(channelId) ?? { messages: [], lastActivityAt: now };
  const userMessage: ChatMessage = { role: "user", content: `${authorName}: ${text}` };

  const reply = await requestChatCompletion([...conversation.messages, userMessage]);
  if (!reply) {
    return undefined;
  }

  conversation.messages.push(userMessage, { role: "assistant", content: reply });
  if (conversation.messages.length > AI_HISTORY_MAX_MESSAGES) {
    conversation.messages.splice(0, conversation.messages.length - AI_HISTORY_MAX_MESSAGES);
  }
  conversation.lastActivityAt = Date.now();
  conversations.set(channelId, conversation);

  return reply;
}
