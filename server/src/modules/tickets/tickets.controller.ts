import type { Request, Response } from 'express';
import { currentUser } from '../../middleware/auth.js';
import * as aiService from '../ai/ai.service.js';
import {
  createCommentSchema,
  createTicketSchema,
  idParamSchema,
  listTicketsQuerySchema,
  updateTicketSchema,
} from './tickets.schemas.js';
import * as ticketsService from './tickets.service.js';

export async function list(req: Request, res: Response) {
  const query = listTicketsQuerySchema.parse(req.query);
  res.json(await ticketsService.listTicketsForUser(currentUser(req), query));
}

export async function create(req: Request, res: Response) {
  const input = createTicketSchema.parse(req.body);
  // Auto-suggest a priority (Claude or rules). It is stored as ai_suggested_priority and
  // used as the priority when the customer did not pick one.
  const suggestion = await aiService.suggestPriority(input.title, input.description);
  const ticket = await ticketsService.createTicket(currentUser(req), input, suggestion.priority);
  res.status(201).json({ ticket, prioritySuggestion: suggestion });
}

export async function aiSummary(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  const user = currentUser(req);
  const ticket = await ticketsService.getTicketForUser(id, user);
  const comments = await ticketsService.getCommentsForUser(id, user);
  res.json({ summary: await aiService.summarizeTicket(ticket, comments) });
}

export async function aiReply(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  const user = currentUser(req);
  const ticket = await ticketsService.getTicketForUser(id, user);
  const comments = await ticketsService.getCommentsForUser(id, user);
  res.json({ suggestion: await aiService.suggestReply(ticket, comments, user) });
}

export async function show(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  res.json({ ticket: await ticketsService.getTicketForUser(id, currentUser(req)) });
}

export async function update(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  const changes = updateTicketSchema.parse(req.body);
  res.json({ ticket: await ticketsService.updateTicketForUser(id, currentUser(req), changes) });
}

export async function remove(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  await ticketsService.deleteTicket(id);
  res.status(204).end();
}

export async function listComments(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  res.json({ comments: await ticketsService.getCommentsForUser(id, currentUser(req)) });
}

export async function addComment(req: Request, res: Response) {
  const { id } = idParamSchema.parse(req.params);
  const input = createCommentSchema.parse(req.body);
  const comment = await ticketsService.addComment(id, currentUser(req), input);
  res.status(201).json({ comment });
}
