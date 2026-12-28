import { afterEach, describe, expect, it, vi } from 'vitest';
import { env } from '../src/config/env.js';

// Replace the real Claude calls with fakes: no network, no API key needed.
vi.mock('../src/modules/ai/ai.claude.js', () => ({
  suggestPriorityWithClaude: vi.fn(),
  summarizeWithClaude: vi.fn(),
  suggestReplyWithClaude: vi.fn(),
}));

const claude = await import('../src/modules/ai/ai.claude.js');
const { suggestPriority } = await import('../src/modules/ai/ai.service.js');

describe('AI service strategy', () => {
  afterEach(() => {
    env.ANTHROPIC_API_KEY = undefined;
    vi.mocked(claude.suggestPriorityWithClaude).mockReset();
  });

  it('uses the rules and never calls Claude when no API key is set', async () => {
    const result = await suggestPriority('Site is down', 'Production outage');

    expect(result).toMatchObject({ priority: 'urgent', source: 'rules' });
    expect(claude.suggestPriorityWithClaude).not.toHaveBeenCalled();
  });

  it('uses Claude when an API key is set', async () => {
    env.ANTHROPIC_API_KEY = 'test-key';
    vi.mocked(claude.suggestPriorityWithClaude).mockResolvedValue({
      priority: 'high',
      reason: 'Billing issue',
    });

    const result = await suggestPriority('Invoice', 'Wrong amount');

    expect(result).toEqual({ priority: 'high', reason: 'Billing issue', source: 'ai' });
  });

  it('falls back to the rules when the Claude call fails', async () => {
    env.ANTHROPIC_API_KEY = 'test-key';
    vi.mocked(claude.suggestPriorityWithClaude).mockRejectedValue(new Error('timeout'));

    const result = await suggestPriority('Quick question', 'How do I change my email?');

    expect(result).toMatchObject({ priority: 'low', source: 'rules' });
  });
});
