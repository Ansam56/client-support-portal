import { configureStore } from '@reduxjs/toolkit';
import authReducer from '../features/auth/authSlice';
import { api } from '../services/api';

// The Redux store: one object holding the app's global state.
//  - auth: who is logged in (our own slice)
//  - api:  RTK Query's cache of server data (tickets, users, stats...)
export const store = configureStore({
  reducer: {
    auth: authReducer,
    [api.reducerPath]: api.reducer,
  },
  // RTK Query's middleware handles caching, refetching and cache lifetimes.
  middleware: (getDefault) => getDefault().concat(api.middleware),
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
