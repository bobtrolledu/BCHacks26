import "server-only";
import OpenAI from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import type { z } from "zod";
import { getServerEnv } from "@/lib/env/server";

/** Raised when the AI provider fails, times out, refuses or returns output that does not match the schema. */
export class AiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiError";
  }
}

let client: OpenAI | null = null;

function getClient(): OpenAI {
  // One retry and a hard timeout so a slow provider cannot hang a request.
  client ??= new OpenAI({ apiKey: getServerEnv().OPENAI_API_KEY, timeout: 45_000, maxRetries: 1 });
  return client;
}

export function chatModel(): string {
  return getServerEnv().OPENAI_CHAT_MODEL;
}

export function embeddingModel(): string {
  return getServerEnv().OPENAI_EMBEDDING_MODEL;
}

/**
 * Asks the chat model for JSON matching `schema` and validates the result
 * with Zod a second time. Invalid output is rejected, never repaired by guessing.
 */
export async function generateStructured<T extends z.ZodType>(options: {
  schema: T;
  name: string;
  system: string;
  user: string;
}): Promise<z.infer<T>> {
  try {
    const completion = await getClient().chat.completions.parse({
      model: chatModel(),
      messages: [
        { role: "system", content: options.system },
        { role: "user", content: options.user },
      ],
      response_format: zodResponseFormat(options.schema, options.name),
    });
    const message = completion.choices[0]?.message;
    if (!message?.parsed) throw new AiError(message?.refusal ? "The model refused the request." : "The model returned no structured output.");
    return options.schema.parse(message.parsed);
  } catch (error) {
    if (error instanceof AiError) throw error;
    throw new AiError(error instanceof Error ? error.message : "Unknown AI provider error.");
  }
}

/** Embeds texts with the configured embedding model (1536 dimensions). */
export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return [];
  try {
    const response = await getClient().embeddings.create({ model: embeddingModel(), input: texts });
    return response.data.sort((a, b) => a.index - b.index).map((item) => item.embedding);
  } catch (error) {
    throw new AiError(error instanceof Error ? error.message : "Unknown embedding error.");
  }
}
