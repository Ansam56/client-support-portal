// npm run db:seed - creates demo accounts and tickets for local development
// (like Laravel's DatabaseSeeder). Safe to run more than once: existing data is kept.
import { env } from '../config/env.js';
import { pool } from '../db/pool.js';
import { findUserByEmailWithPassword } from '../modules/users/users.repository.js';
import { createUser } from '../modules/users/users.service.js';
import type { Priority, Role, TicketStatus } from '../types/domain.js';
import { AppError } from '../utils/AppError.js';

// Demo data must never reach a real production database by accident.
// docker-compose opts in explicitly with SEED_DEMO_DATA=true for the local demo.
if (env.NODE_ENV === 'production' && process.env.SEED_DEMO_DATA !== 'true') {
  console.error('Refusing to seed demo data in production (set SEED_DEMO_DATA=true to override).');
  process.exit(1);
}

// Demo-only password, shared by all seeded accounts. Never use it for real accounts.
const DEMO_PASSWORD = 'Password123!';

const demoUsers: { name: string; email: string; role: Role }[] = [
  { name: 'Ada Admin', email: 'admin@example.com', role: 'admin' },
  { name: 'Alex Agent', email: 'agent@example.com', role: 'agent' },
  { name: 'Sam Agent', email: 'agent2@example.com', role: 'agent' },
  { name: 'Casey Customer', email: 'customer@example.com', role: 'customer' },
  { name: 'Jordan Customer', email: 'customer2@example.com', role: 'customer' },
];

interface DemoTicket {
  customer: string;
  title: string;
  description: string;
  status: TicketStatus;
  priority: Priority;
  assignee?: string;
  hoursAgo: number;
  resolvedAfterHours?: number;
  comments?: { author: string; body: string; internal?: boolean }[];
}

const demoTickets: DemoTicket[] = [
  {
    customer: 'customer@example.com',
    title: 'Cannot log in after password reset',
    description:
      'I reset my password this morning but the new one is rejected. I tried twice and cleared my browser cache.',
    status: 'in_progress',
    priority: 'high',
    assignee: 'agent@example.com',
    hoursAgo: 5,
    comments: [
      { author: 'agent@example.com', body: 'Thanks Casey, I am checking your account now.' },
      { author: 'agent@example.com', body: 'Account shows 5 failed attempts - probably locked.', internal: true },
      { author: 'customer@example.com', body: 'Thank you, I still cannot get in.' },
    ],
  },
  {
    customer: 'customer@example.com',
    title: 'Charged twice for December',
    description: 'My card was charged twice for the December subscription. Please refund one payment.',
    status: 'resolved',
    priority: 'high',
    assignee: 'agent2@example.com',
    hoursAgo: 72,
    resolvedAfterHours: 6,
    comments: [
      { author: 'agent2@example.com', body: 'Sorry about that! The duplicate payment has been refunded.' },
    ],
  },
  {
    customer: 'customer2@example.com',
    title: 'Dashboard is down for our whole team',
    description: 'Since 9:00 nobody in our company can open the dashboard. We get a 500 error. This is urgent.',
    status: 'open',
    priority: 'urgent',
    hoursAgo: 1,
  },
  {
    customer: 'customer2@example.com',
    title: 'How do I export my data to CSV?',
    description: 'Is there a way to export all my invoices to a CSV file?',
    status: 'closed',
    priority: 'low',
    assignee: 'agent@example.com',
    hoursAgo: 120,
    resolvedAfterHours: 2,
    comments: [
      { author: 'agent@example.com', body: 'Yes! Go to Billing > Invoices and click "Export CSV".' },
      { author: 'customer2@example.com', body: 'Found it, thanks!' },
    ],
  },
  {
    customer: 'customer@example.com',
    title: 'Feature request: dark mode',
    description: 'It would be nice to have a dark mode for the portal. My eyes would thank you.',
    status: 'open',
    priority: 'low',
    hoursAgo: 30,
  },
  {
    customer: 'customer2@example.com',
    title: 'Email notifications not arriving',
    description: 'I stopped receiving email notifications about my tickets two days ago. Spam folder is empty.',
    status: 'open',
    priority: 'medium',
    assignee: 'agent2@example.com',
    hoursAgo: 48,
    comments: [
      { author: 'agent2@example.com', body: 'Mail provider had delays this week, checking logs.', internal: true },
    ],
  },
  {
    customer: 'customer@example.com',
    title: 'Wrong VAT number on invoice',
    description: 'My latest invoice shows an old VAT number. Can you update it and resend the invoice?',
    status: 'resolved',
    priority: 'medium',
    assignee: 'agent@example.com',
    hoursAgo: 200,
    resolvedAfterHours: 20,
  },
];

async function seedUsers(): Promise<Map<string, number>> {
  const ids = new Map<string, number>();
  for (const demo of demoUsers) {
    try {
      const user = await createUser({ ...demo, password: DEMO_PASSWORD });
      console.log(`Created ${demo.role.padEnd(8)} ${demo.email}`);
      ids.set(demo.email, user.id);
    } catch (err) {
      if (!(err instanceof AppError && err.statusCode === 409)) throw err;
      console.log(`Exists  ${demo.role.padEnd(8)} ${demo.email}`);
      ids.set(demo.email, (await findUserByEmailWithPassword(demo.email))!.id);
    }
  }
  return ids;
}

async function seedTickets(ids: Map<string, number>) {
  const { rows } = await pool.query<{ count: number }>('SELECT count(*)::int AS count FROM tickets');
  if (rows[0]!.count > 0) {
    console.log('Tickets already exist - skipping demo tickets');
    return;
  }

  for (const t of demoTickets) {
    const { rows: inserted } = await pool.query<{ id: number }>(
      `INSERT INTO tickets (title, description, status, priority, ai_suggested_priority,
                            customer_id, assignee_id, created_at, updated_at, resolved_at)
       VALUES ($1, $2, $3, $4, $4, $5, $6,
               now() - make_interval(hours => $7), now() - make_interval(hours => $7),
               CASE WHEN $8::int IS NULL THEN NULL
                    ELSE now() - make_interval(hours => $7) + make_interval(hours => $8::int) END)
       RETURNING id`,
      [
        t.title, t.description, t.status, t.priority, ids.get(t.customer),
        t.assignee ? ids.get(t.assignee) : null, t.hoursAgo, t.resolvedAfterHours ?? null,
      ],
    );
    for (const [i, c] of (t.comments ?? []).entries()) {
      await pool.query(
        `INSERT INTO comments (ticket_id, author_id, body, is_internal, created_at)
         VALUES ($1, $2, $3, $4, now() - make_interval(hours => $5) + make_interval(mins => $6))`,
        [inserted[0]!.id, ids.get(c.author), c.body, c.internal ?? false, t.hoursAgo, (i + 1) * 20],
      );
    }
  }
  console.log(`Created ${demoTickets.length} demo tickets`);
}

try {
  const ids = await seedUsers();
  await seedTickets(ids);
  console.log('\nAll demo accounts use the password defined in src/scripts/db-seed.ts');
} finally {
  await pool.end();
}
