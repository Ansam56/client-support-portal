import type { PublicUser } from './domain.js';

// Adds req.user to Express's Request type. requireAuth fills it in.
// Similar to how Laravel gives you $request->user().
declare global {
  namespace Express {
    interface Request {
      user?: PublicUser;
    }
  }
}

export {};
