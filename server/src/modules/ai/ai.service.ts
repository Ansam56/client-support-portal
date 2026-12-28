import { env } from '../../config/env.js';
import type { Comment, PublicUser, Ticket } from '../../types/domain.js';
import * as claude from './ai.claude.js';
import * as rules from './ai.rules.js';
import type {
  PrioritySuggestion,
  ReplySuggestion,
  TicketSummary,
  WithSource,
} from './ai.types.js';

// The one entry point for AI features. Strategy:
//   API key set  -> ask Claude; on any error, log it and use the rules.
//   no API key   -> use the rules straight away.
// Callers always get an answer and a `source` saying which path produced it.

export const isAiEnabled = () => Boolean(env.ANTHROPIC_API_KEY);

async function withFallback<T>(
  label: string,
  useClaude: () => Promise<T>,
  useRules: () => T,
): Promise<WithSource<T>> {
  if (isAiEnabled()) {
    try {
      return { ...(await useClaude()), source: 'ai' };
    } catch (err) {
      if (env.NODE_ENV !== 'test') {
        console.warn(`AI ${label} failed, using rule-based fallback:`, (err as Error).message);
      }
    }
  }
  return { ...useRules(), source: 'rules' };
}

export function suggestPriority(
  title: string,
  description: string,
): Promise<WithSource<PrioritySuggestion>> {
  return withFallback(
    'priority',
    () => claude.suggestPriorityWithClaude(title, description),
    () => rules.suggestPriorityByRules(title, description),
  );
}

export function summarizeTicket(
  ticket: Ticket,
  comments: Comment[],
): Promise<WithSource<TicketSummary>> {
  return withFallback(
    'summary',
    () => claude.summarizeWithClaude(ticket, comments),
    () => rules.summarizeByRules(ticket, comments),
  );
}

export function suggestReply(
  ticket: Ticket,
  comments: Comment[],
  agent: PublicUser,
): Promise<WithSource<ReplySuggestion>> {
  return withFallback(
    'reply',
    () => claude.suggestReplyWithClaude(ticket, comments, agent.name),
    () => rules.suggestReplyByRules(ticket, agent.name),
  );
}
