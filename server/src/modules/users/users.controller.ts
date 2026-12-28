import type { Request, Response } from 'express';
import { createUserSchema, listUsersQuerySchema } from './users.schemas.js';
import * as usersService from './users.service.js';

export async function list(req: Request, res: Response) {
  const filter = listUsersQuerySchema.parse(req.query);
  const users = await usersService.getUsers(filter);
  res.json({ users });
}

export async function create(req: Request, res: Response) {
  const input = createUserSchema.parse(req.body);
  const user = await usersService.createUser(input);
  res.status(201).json({ user });
}
