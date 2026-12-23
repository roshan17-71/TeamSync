import { supabase } from './supabase';

const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/+$/, '');

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  if (!API_URL) {
    throw new ApiError('EXPO_PUBLIC_API_URL is not configured.', 0);
  }

  const { data } = await supabase.auth.getSession();
  const accessToken = data.session?.access_token;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(
      'Unable to reach the TeamSync server. Check that FastAPI is running and your phone is on the same network.',
      0,
    );
  }

  const text = await response.text();
  let json: unknown = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }

  if (!response.ok) {
    const detail =
      json && typeof json === 'object' && 'detail' in json
        ? String((json as { detail: unknown }).detail)
        : `Request failed (${response.status})`;
    throw new ApiError(detail, response.status);
  }

  return json as T;
}

export interface Profile {
  id: string;
  name: string;
  created_at: string;
}

export type TeamRole = 'leader' | 'member';

export interface TeamSummary {
  id: string;
  name: string;
  description: string;
  invite_code: string;
  created_at: string;
  role: TeamRole;
  member_count: number;
}

export interface TeamMember {
  user_id: string;
  name: string;
  role: TeamRole;
  joined_at: string;
}

export interface TeamDetail {
  id: string;
  name: string;
  description: string;
  invite_code: string;
  created_at: string;
  my_role: TeamRole;
  members: TeamMember[];
}

export const api = {
  getMe: () => request<Profile>('/me'),
  updateMe: (name: string) =>
    request<Profile>('/me', {
      method: 'PATCH',
      body: JSON.stringify({ name }),
    }),

  listTeams: () => request<TeamSummary[]>('/teams'),
  createTeam: (name: string, description: string) =>
    request<TeamSummary>('/teams', {
      method: 'POST',
      body: JSON.stringify({ name, description }),
    }),
  joinTeam: (invite_code: string) =>
    request<TeamSummary>('/teams/join', {
      method: 'POST',
      body: JSON.stringify({ invite_code }),
    }),
  getTeam: (teamId: string) => request<TeamDetail>(`/teams/${teamId}`),
  updateTeam: (teamId: string, body: { name?: string; description?: string }) =>
    request<Omit<TeamSummary, 'role' | 'member_count'>>(`/teams/${teamId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  updateMemberRole: (teamId: string, userId: string, role: TeamRole) =>
    request(`/teams/${teamId}/members/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),
  removeMember: (teamId: string, userId: string) =>
    request<void>(`/teams/${teamId}/members/${userId}`, {
      method: 'DELETE',
    }),
  leaveTeam: (teamId: string) =>
    request<void>(`/teams/${teamId}/members/me`, {
      method: 'DELETE',
    }),
};
