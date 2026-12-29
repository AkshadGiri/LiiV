import { Logger } from '@nestjs/common';
import { z } from 'zod';
import type { Env } from '../../config/env';

/** Null when the server has no model. Another provider only needs to implement `write`. */
export const LANGUAGE_MODEL = Symbol('LANGUAGE_MODEL');

export interface LanguageModel {
  name: string;
  /** Returns the text the model wrote, or null when it failed. Never throws. */
  write(instructions: string, input: string): Promise<string | null>;
}

/** Local models can be slow. The web proxy waits a little longer than this. */
const TIMEOUT_MS = 90_000;
const MAX_LENGTH = 1_200;

const outputSchema = z.object({ text: z.string().trim().min(1).max(MAX_LENGTH) });
const replySchema = z.object({ message: z.object({ content: z.string() }) });

export class OllamaModel implements LanguageModel {
  private readonly logger = new Logger(OllamaModel.name);

  constructor(
    private readonly url: string,
    readonly name: string,
  ) {}

  async write(instructions: string, input: string): Promise<string | null> {
    try {
      const response = await fetch(new URL('/api/chat', this.url), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          model: this.name,
          stream: false,
          think: false,
          format: z.toJSONSchema(outputSchema),
          options: { temperature: 0 },
          messages: [
            { role: 'system', content: instructions },
            { role: 'user', content: input },
          ],
        }),
        redirect: 'error',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) {
        this.logger.warn(`The model answered with status ${response.status}`);
        return null;
      }
      const { message } = replySchema.parse(await response.json());
      return outputSchema.parse(JSON.parse(message.content)).text;
    } catch (error) {
      // Only the kind of failure is logged. Messages could contain personal data.
      this.logger.warn(
        `The model gave no usable text (${error instanceof Error ? error.name : ''})`,
      );
      return null;
    }
  }
}

export const createLanguageModel = ({ OLLAMA_URL, OLLAMA_MODEL }: Env): LanguageModel | null =>
  OLLAMA_URL && OLLAMA_MODEL ? new OllamaModel(OLLAMA_URL, OLLAMA_MODEL) : null;

const numbersIn = (text: string): string[] =>
  (text.match(/\d+(?:[.,]\d+)*/g) ?? []).map((value) => value.replaceAll(',', ''));
const CAUSAL =
  /\b(because|caus(e|es|ed|ing)|due to|thanks to|leads? to|led to|results? in|resulted in|makes? you|made you)\b/i;

/** Accepts text only if every number is in the facts and nothing is presented as a cause. */
export function isSupported(text: string, facts: string): boolean {
  const known = new Set(numbersIn(facts));
  return numbersIn(text).every((value) => known.has(value)) && !CAUSAL.test(text);
}
