import { z } from 'zod';

// Zod schemas = Laravel Form Request rules. parse() returns clean, typed data
// or throws a ZodError, which the error handler turns into a 400.
// Unknown fields (e.g. "role" sent by a customer) are stripped automatically.

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Must be a valid email address'));

// bcrypt only uses the first 72 bytes of a password, so we cap the length.
export const newPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters');

export const nameSchema = z.string().trim().min(1, 'Name is required').max(100);

export const registerSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: newPasswordSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
});
