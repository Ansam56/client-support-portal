import type { Comment, Priority, Ticket } from '../../types/domain.js';
import type { PrioritySuggestion, ReplySuggestion, TicketSummary } from './ai.types.js';

// Rule-based fallback: simple, predictable logic used when no API key is set
// or when the AI call fails. It keeps the app (and the tests) working offline.

const PRIORITY_KEYWORDS: { priority: Priority; words: string[] }[] = [
  {
    priority: 'urgent',
    words: [
      'urgent', 'asap', 'emergency', 'outage', 'down', 'security', 'breach', 'hacked',
      'data loss', 'production', 'all users', 'cannot access anything',
    ],
  },
  {
    priority: 'high',
    words: [
      'error', 'fail', 'failed', 'broken', 'crash', "can't", 'cannot', 'unable', 'not working',
      'charged twice', 'refund', 'payment', 'locked out',
    ],
  },
  {
    priority: 'low',
    words: [
      'question', 'how do i', 'how to', 'feature request', 'suggestion', 'typo', 'would be nice',
      'feedback',
    ],
  },
];

/** Picks the first priority whose keywords appear in the text (urgent is checked first). */
export function suggestPriorityByRules(title: string, description: string): PrioritySuggestion {
  const text = `${title} ${description}`.toLowerCase();

  for (const { priority, words } of PRIORITY_KEYWORDS) {
    const match = words.find((word) => text.includes(word));
    if (match) return { priority, reason: `Matched the keyword "${match}".` };
  }
  return { priority: 'medium', reason: 'No priority keywords found; using the default.' };
}

function firstSentences(text: string, max = 2): string {
  const sentences = text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+/);
  const joined = sentences.slice(0, max).join(' ');
  return joined.length > 280 ? `${joined.slice(0, 277)}...` : joined;
}

export function summarizeByRules(ticket: Ticket, comments: Comment[]): TicketSummary {
  const publicReplies = comments.filter((c) => !c.isInternal);
  const lastReply = publicReplies.at(-1);

  const keyPoints = [
    `Status: ${ticket.status.replace('_', ' ')}, priority: ${ticket.priority}.`,
    ticket.assignee ? `Assigned to ${ticket.assignee.name}.` : 'Not assigned yet.',
    `${publicReplies.length} public repl${publicReplies.length === 1 ? 'y' : 'ies'}, ` +
      `${comments.length - publicReplies.length} internal note(s).`,
  ];
  if (lastReply) {
    keyPoints.push(`Last reply by ${lastReply.author.name}: "${firstSentences(lastReply.body, 1)}"`);
  }

  return {
    summary: `${ticket.customer.name} reports: ${firstSentences(ticket.description)}`,
    keyPoints,
  };
}

export function suggestReplyByRules(ticket: Ticket, agentName: string): ReplySuggestion {
  const firstName = ticket.customer.name.split(' ')[0] ?? ticket.customer.name;

  const middle: Record<Ticket['status'], string> = {
    open: `Thank you for reaching out about "${ticket.title}". We have received your request and are looking into it now.`,
    in_progress: `We are actively working on "${ticket.title}" and will update you as soon as we have more information.`,
    resolved: `We believe "${ticket.title}" is now resolved. Could you please confirm that everything works as expected on your side?`,
    closed: `This ticket ("${ticket.title}") has been closed. If the problem comes back, just reply here and we will reopen it.`,
  };
  const urgency =
    ticket.priority === 'urgent' || ticket.priority === 'high'
      ? ' We understand this is affecting you and have made it a priority.'
      : '';

  return {
    reply: `Hi ${firstName},\n\n${middle[ticket.status]}${urgency}\n\nBest regards,\n${agentName}`,
  };
}
