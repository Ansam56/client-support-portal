import {
  createApi,
  fetchBaseQuery,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
} from '@reduxjs/toolkit/query/react';
import { loggedOut } from '../features/auth/authSlice';
import type {
  Comment,
  Paginated,
  Priority,
  PrioritySuggestion,
  ReplySuggestion,
  Role,
  Stats,
  Ticket,
  TicketQuery,
  TicketStatus,
  TicketSummary,
  User,
} from '../types';

// RTK Query: describes every API endpoint once. It generates React hooks
// (useGetTicketsQuery, useCreateTicketMutation, ...) that handle loading state,
// errors and caching. "Tags" tell it which cached data to refetch after a change.

interface RootStateLike {
  auth: { token: string | null };
}

const rawBaseQuery = fetchBaseQuery({
  baseUrl: '/api',
  prepareHeaders: (headers, { getState }) => {
    const token = (getState() as RootStateLike).auth.token;
    if (token) headers.set('Authorization', `Bearer ${token}`);
    return headers;
  },
});

// If a request returns 401 (expired or invalid token), log the user out.
// Login itself is excluded: there a 401 just means "wrong password".
const baseQuery: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (
  args,
  baseApi,
  extra,
) => {
  const result = await rawBaseQuery(args, baseApi, extra);
  const url = typeof args === 'string' ? args : args.url;
  if (result.error?.status === 401 && !url.startsWith('/auth/login')) {
    baseApi.dispatch(logout());
  }
  return result;
};

/** Logs out and clears every cached response, so the next user sees nothing stale. */
export function logout() {
  return (dispatch: (action: unknown) => void) => {
    dispatch(loggedOut());
    dispatch(api.util.resetApiState());
  };
}

/** Removes empty values so they are not sent as ?status=&priority= */
function cleanParams(query: object) {
  return Object.fromEntries(
    Object.entries(query).filter(([, v]) => v !== undefined && v !== null && v !== ''),
  );
}

export const api = createApi({
  reducerPath: 'api',
  baseQuery,
  tagTypes: ['Ticket', 'Comment', 'User', 'Stats'],
  endpoints: (build) => ({
    // ---- auth ----
    login: build.mutation<{ token: string; user: User }, { email: string; password: string }>({
      query: (body) => ({ url: '/auth/login', method: 'POST', body }),
    }),
    register: build.mutation<
      { token: string; user: User },
      { name: string; email: string; password: string }
    >({
      query: (body) => ({ url: '/auth/register', method: 'POST', body }),
    }),
    me: build.query<{ user: User }, void>({ query: () => '/auth/me' }),

    // ---- tickets ----
    getTickets: build.query<Paginated<Ticket>, TicketQuery>({
      query: (params) => ({ url: '/tickets', params: cleanParams(params) }),
      providesTags: (result) => [
        { type: 'Ticket', id: 'LIST' },
        ...(result?.data.map((t) => ({ type: 'Ticket' as const, id: t.id })) ?? []),
      ],
    }),
    getTicket: build.query<{ ticket: Ticket }, number>({
      query: (id) => `/tickets/${id}`,
      providesTags: (_r, _e, id) => [{ type: 'Ticket', id }],
    }),
    createTicket: build.mutation<
      { ticket: Ticket; prioritySuggestion: PrioritySuggestion },
      { title: string; description: string; priority?: Priority }
    >({
      query: (body) => ({ url: '/tickets', method: 'POST', body }),
      invalidatesTags: [{ type: 'Ticket', id: 'LIST' }, 'Stats'],
    }),
    updateTicket: build.mutation<
      { ticket: Ticket },
      {
        id: number;
        changes: Partial<{
          title: string;
          description: string;
          status: TicketStatus;
          priority: Priority;
          assigneeId: number | null;
        }>;
      }
    >({
      query: ({ id, changes }) => ({ url: `/tickets/${id}`, method: 'PATCH', body: changes }),
      invalidatesTags: (_r, _e, { id }) => [
        { type: 'Ticket', id },
        { type: 'Ticket', id: 'LIST' },
        'Stats',
      ],
    }),
    deleteTicket: build.mutation<void, number>({
      query: (id) => ({ url: `/tickets/${id}`, method: 'DELETE' }),
      invalidatesTags: [{ type: 'Ticket', id: 'LIST' }, 'Stats'],
    }),

    // ---- comments ----
    getComments: build.query<{ comments: Comment[] }, number>({
      query: (ticketId) => `/tickets/${ticketId}/comments`,
      providesTags: (_r, _e, ticketId) => [{ type: 'Comment', id: ticketId }],
    }),
    addComment: build.mutation<
      { comment: Comment },
      { ticketId: number; body: string; isInternal: boolean }
    >({
      query: ({ ticketId, ...body }) => ({
        url: `/tickets/${ticketId}/comments`,
        method: 'POST',
        body,
      }),
      invalidatesTags: (_r, _e, { ticketId }) => [{ type: 'Comment', id: ticketId }],
    }),

    // ---- AI ----
    aiStatus: build.query<{ enabled: boolean }, void>({ query: () => '/ai/status' }),
    suggestPriority: build.mutation<
      { suggestion: PrioritySuggestion },
      { title: string; description: string }
    >({
      query: (body) => ({ url: '/ai/priority', method: 'POST', body }),
    }),
    summarizeTicket: build.mutation<{ summary: TicketSummary }, number>({
      query: (id) => ({ url: `/tickets/${id}/ai/summary`, method: 'POST' }),
    }),
    suggestReply: build.mutation<{ suggestion: ReplySuggestion }, number>({
      query: (id) => ({ url: `/tickets/${id}/ai/reply`, method: 'POST' }),
    }),

    // ---- admin & stats ----
    getUsers: build.query<{ users: User[] }, { role?: Role } | void>({
      query: (params) => ({ url: '/users', params: cleanParams(params ?? {}) }),
      providesTags: ['User'],
    }),
    createUser: build.mutation<
      { user: User },
      { name: string; email: string; password: string; role: Role }
    >({
      query: (body) => ({ url: '/users', method: 'POST', body }),
      invalidatesTags: ['User'],
    }),
    getStats: build.query<{ stats: Stats }, void>({
      query: () => '/stats',
      providesTags: ['Stats'],
    }),
  }),
});

export const {
  useLoginMutation,
  useRegisterMutation,
  useMeQuery,
  useGetTicketsQuery,
  useGetTicketQuery,
  useCreateTicketMutation,
  useUpdateTicketMutation,
  useDeleteTicketMutation,
  useGetCommentsQuery,
  useAddCommentMutation,
  useAiStatusQuery,
  useSuggestPriorityMutation,
  useSummarizeTicketMutation,
  useSuggestReplyMutation,
  useGetUsersQuery,
  useCreateUserMutation,
  useGetStatsQuery,
} = api;

/** Turns an RTK Query error into a message for the UI. */
export function errorMessage(error: unknown): string {
  if (!error || typeof error !== 'object') return 'Something went wrong';
  const err = error as FetchBaseQueryError;
  if (err.status === 'FETCH_ERROR') return 'Cannot reach the server. Is the API running?';
  const data = err.data as { error?: { message?: string; details?: Record<string, string[]> } };
  const details = data?.error?.details;
  if (details && typeof details === 'object') {
    const first = Object.entries(details).find(([, msgs]) => Array.isArray(msgs) && msgs.length);
    if (first) return `${first[0]}: ${first[1][0]}`;
  }
  return data?.error?.message ?? 'Something went wrong';
}
