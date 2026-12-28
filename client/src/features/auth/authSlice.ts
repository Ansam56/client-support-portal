import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { User } from '../../types';

// The auth slice holds who is logged in. It is saved to localStorage
// so a page refresh keeps the user logged in.

interface AuthState {
  token: string | null;
  user: User | null;
}

const STORAGE_KEY = 'support-portal-auth';

function loadState(): AuthState {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return JSON.parse(saved) as AuthState;
  } catch {
    // corrupted value: start logged out
  }
  return { token: null, user: null };
}

const authSlice = createSlice({
  name: 'auth',
  initialState: loadState,
  reducers: {
    // Redux Toolkit uses Immer, so "mutating" state here is safe:
    // it produces a new immutable state behind the scenes.
    loggedIn(state, action: PayloadAction<{ token: string; user: User }>) {
      state.token = action.payload.token;
      state.user = action.payload.user;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    },
    userRefreshed(state, action: PayloadAction<User>) {
      state.user = action.payload;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    },
    loggedOut(state) {
      state.token = null;
      state.user = null;
      localStorage.removeItem(STORAGE_KEY);
    },
  },
});

export const { loggedIn, userRefreshed, loggedOut } = authSlice.actions;
export default authSlice.reducer;
