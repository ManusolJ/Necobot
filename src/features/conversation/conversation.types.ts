import type { ChatMessage } from "@infrastructure/ai/ollama.types.js";

export interface ChannelConversation {
  messages: ChatMessage[];
  lastActivityAt: number;
}
