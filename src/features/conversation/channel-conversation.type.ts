import type { ChatMessage } from "@infrastructure/ai/chat-message.type.js";

export interface ChannelConversation {
  messages: ChatMessage[];
  lastActivityAt: number;
}
