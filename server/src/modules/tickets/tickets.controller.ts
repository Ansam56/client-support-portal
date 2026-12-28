import type { Request, Response } from 'express';
import { currentUser } from '../../middleware/auth.js';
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
  const ticket = await ticketsService.createTicket(currentUser(req), input);
  res.status(201).json({ ticket });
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
