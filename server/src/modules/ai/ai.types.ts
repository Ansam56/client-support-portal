import { z } from 'zod';
import { PRIORITIES } from '../../types/domain.js';

// Zod schemas for the AI results. They are used twice:
//  1. sent to Claude as the required JSON output format (structured outputs),
//  2. as the TypeScript types the rest of the app uses.
// The rule-based fallback returns exactly the same shapes.

export const prioritySuggestionSchema = z.object({
  priority: z.enum(PRIORITIES),
  reason: z.string(),
});

export const ticketSummarySchema = z.object({
  summary: z.string(),
  keyPoints: z.array(z.string()),
});

export const replySuggestionSchema = z.object({
  reply: z.string(),
});

export type PrioritySuggestion = z.infer<typeof prioritySuggestionSchema>;
export type TicketSummary = z.infer<typeof ticketSummarySchema>;
export type ReplySuggestion = z.infer<typeof replySuggestionSchema>;

/** Where a result came from, so the UI can show "AI" or "Rules". */
export type AiSource = 'ai' | 'rules';
export type WithSource<T> = T & { source: AiSource };
