import { env } from "@infrastructure/config/env.config.js";
import { logger } from "@infrastructure/config/logger.config.js";

import type { ChatMessage } from "./chat-message.type.js";

import {
  AI_MODEL_NAME,
  AI_KEEP_ALIVE,
  AI_MAX_REPLY_TOKENS,
  AI_ERROR_BODY_LOG_LIMIT,
  AI_GENERATION_TIMEOUT_MS,
} from "./ollama.constants.js";

/**
 * Sends the conversation to the persona model and returns its reply without <think> blocks.
 * Returns undefined on any failure or an empty reply.
 */
export async function requestChatCompletion(messages: ChatMessage[]): Promise<string | undefined> {
  try {
    const response = await fetch(`${env.OLLAMA_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: AI_MODEL_NAME,
        messages,
        stream: false,
        think: false,
        keep_alive: AI_KEEP_ALIVE,
        options: { num_predict: AI_MAX_REPLY_TOKENS },
      }),
      signal: AbortSignal.timeout(AI_GENERATION_TIMEOUT_MS),
    });

    if (!response.ok) {
      const body = await response.text();
      logger.error({ status: response.status, body: body.slice(0, AI_ERROR_BODY_LOG_LIMIT) }, "Ollama request failed");
      return undefined;
    }

    const data = (await response.json()) as { message?: { content?: string } };
    const content = data.message?.content?.replace(/<think>[\s\S]*?<\/think>/gu, "").trim();
    return content ? content : undefined;
  } catch (error) {
    logger.error({ err: error }, "Ollama request errored");
    return undefined;
  }
}
