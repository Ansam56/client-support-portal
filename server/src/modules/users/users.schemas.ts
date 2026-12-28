import { z } from 'zod';
import { ROLES } from '../../types/domain.js';
import { emailSchema, nameSchema, newPasswordSchema } from '../auth/auth.schemas.js';

/** Admin creates a user of any role (usually an agent). */
export const createUserSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: newPasswordSchema,
  role: z.enum(ROLES).default('agent'),
});

export const listUsersQuerySchema = z.object({
  role: z.enum(ROLES).optional(),
});
