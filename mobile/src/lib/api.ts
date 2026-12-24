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

function buildQuery(params: Record<string, string | boolean | undefined>): string {
  const qs = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return qs ? `?${qs}` : '';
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
  github_repo?: string | null;
  created_at: string;
  my_role: TeamRole;
  members: TeamMember[];
}

export type TaskPriority = 'low' | 'medium' | 'high';
export type TaskStatus = 'pending' | 'in_progress' | 'completed';

export interface TaskItem {
  id: string;
  team_id: string;
  team_name?: string | null;
  title: string;
  description: string;
  assignee_id: string | null;
  assignee_name: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  due_date: string | null;
  is_overdue: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
  my_role?: TeamRole;
}

export interface TaskFilters {
  status?: TaskStatus;
  priority?: TaskPriority;
  assignee_id?: string;
  team_id?: string;
  overdue?: boolean;
}

export interface TaskCreateBody {
  title: string;
  description: string;
  assignee_id?: string | null;
  priority: TaskPriority;
  due_date?: string | null;
}

export interface TaskUpdateBody {
  title?: string;
  description?: string;
  assignee_id?: string | null;
  clear_assignee?: boolean;
  priority?: TaskPriority;
  due_date?: string | null;
  clear_due_date?: boolean;
  status?: TaskStatus;
}

export interface CommentItem {
  id: string;
  task_id: string;
  user_id: string;
  user_name: string;
  body: string;
  created_at: string;
}

export interface ActivityItem {
  id: string;
  team_id: string;
  actor_id: string;
  task_id: string | null;
  action: string;
  summary: string;
  created_at: string;
}

export interface DashboardData {
  user_name: string;
  counts: {
    teams: number;
    pending: number;
    completed: number;
    overdue: number;
  };
  due_soon_tasks: TaskItem[];
  upcoming_deadlines: TaskItem[];
  recent_tasks: TaskItem[];
}

export interface MemberProgress {
  user_id: string;
  name: string;
  role: TeamRole;
  total_tasks: number;
  completed_tasks: number;
  pending_tasks: number;
  completion_percent: number;
}

export interface TeamProgress {
  team_id: string;
  total_tasks: number;
  completed_tasks: number;
  in_progress_tasks: number;
  pending_tasks: number;
  overdue_tasks: number;
  completion_percent: number;
  members: MemberProgress[];
}

export interface ChatMessage {
  id: string;
  team_id: string;
  user_id: string;
  user_name: string;
  body: string;
  created_at: string;
}

export interface MessagesPage {
  messages: ChatMessage[];
  has_more: boolean;
  next_before: string | null;
}

export interface UnreadInfo {
  unread_count: number;
  last_read_at: string | null;
}

export type GitHubSection = 'overview' | 'files' | 'commits' | 'pulls' | 'issues';

export interface GitHubOverview {
  repo: string;
  description: string;
  stars: number;
  forks: number;
  default_branch: string;
  html_url: string;
  readme: string;
}

export interface GitHubDirEntry {
  name: string;
  path: string;
  type: 'dir' | 'file';
  size: number;
  html_url: string;
}

export type GitHubFilesResponse =
  | { kind: 'dir'; path: string; items: GitHubDirEntry[] }
  | {
      kind: 'file';
      name: string;
      path: string;
      size: number;
      html_url: string;
      is_binary_or_large: boolean;
      content: string | null;
    };

export interface GitHubCommit {
  sha: string;
  message: string;
  author: string;
  date: string;
  html_url: string;
}

export interface GitHubIssueOrPR {
  number: number;
  title: string;
  author: string;
  state: string;
  created_at: string;
  html_url: string;
}

export interface AiSummaryResponse {
  summary: string;
  empty: boolean;
  cached: boolean;
  message_count?: number;
  remaining_today: number;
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

  listMyTasks: (filters: TaskFilters = {}) =>
    request<TaskItem[]>(
      `/me/tasks${buildQuery({
        status: filters.status,
        priority: filters.priority,
        team_id: filters.team_id,
        overdue: filters.overdue,
      })}`,
    ),
  listTeamTasks: (teamId: string, filters: TaskFilters = {}) =>
    request<TaskItem[]>(
      `/teams/${teamId}/tasks${buildQuery({
        status: filters.status,
        priority: filters.priority,
        assignee_id: filters.assignee_id,
        overdue: filters.overdue,
      })}`,
    ),
  createTask: (teamId: string, body: TaskCreateBody) =>
    request<TaskItem>(`/teams/${teamId}/tasks`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getTask: (taskId: string) => request<TaskItem>(`/tasks/${taskId}`),
  updateTask: (taskId: string, body: TaskUpdateBody) =>
    request<TaskItem>(`/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  updateTaskStatus: (taskId: string, status: TaskStatus) =>
    request<TaskItem>(`/tasks/${taskId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  deleteTask: (taskId: string) =>
    request<void>(`/tasks/${taskId}`, {
      method: 'DELETE',
    }),

  listComments: (taskId: string) =>
    request<CommentItem[]>(`/tasks/${taskId}/comments`),
  addComment: (taskId: string, body: string) =>
    request<CommentItem>(`/tasks/${taskId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    }),
  getTeamActivity: (teamId: string) =>
    request<ActivityItem[]>(`/teams/${teamId}/activity`),

  getDashboard: () => request<DashboardData>('/me/dashboard'),
  getTeamProgress: (teamId: string) =>
    request<TeamProgress>(`/teams/${teamId}/progress`),

  listMessages: (teamId: string, before?: string) =>
    request<MessagesPage>(
      `/teams/${teamId}/messages${buildQuery({ before })}`,
    ),
  sendMessage: (teamId: string, body: string) =>
    request<ChatMessage>(`/teams/${teamId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    }),
  markMessagesRead: (teamId: string) =>
    request<{ last_read_at: string }>(`/teams/${teamId}/messages/read`, {
      method: 'POST',
    }),
  getUnreadCount: (teamId: string) =>
    request<UnreadInfo>(`/teams/${teamId}/unread`),

  linkGitHubRepo: (teamId: string, repo: string) =>
    request<{ github_repo: string }>(`/teams/${teamId}/github`, {
      method: 'PUT',
      body: JSON.stringify({ repo }),
    }),
  unlinkGitHubRepo: (teamId: string) =>
    request<void>(`/teams/${teamId}/github`, {
      method: 'DELETE',
    }),
  getGitHubOverview: (teamId: string) =>
    request<GitHubOverview>(`/teams/${teamId}/github/overview`),
  getGitHubFiles: (teamId: string, path = '') =>
    request<GitHubFilesResponse>(
      `/teams/${teamId}/github/files${buildQuery({ path })}`,
    ),
  getGitHubCommits: (teamId: string) =>
    request<{ items: GitHubCommit[] }>(`/teams/${teamId}/github/commits`),
  getGitHubPulls: (teamId: string) =>
    request<{ items: GitHubIssueOrPR[] }>(`/teams/${teamId}/github/pulls`),
  getGitHubIssues: (teamId: string) =>
    request<{ items: GitHubIssueOrPR[] }>(`/teams/${teamId}/github/issues`),

  aiCatchUp: (teamId: string) =>
    request<AiSummaryResponse>(`/teams/${teamId}/ai/catch-up`, {
      method: 'POST',
    }),
  aiChatSummary: (teamId: string, mode: 'unread' | 'last_24h') =>
    request<AiSummaryResponse>(`/teams/${teamId}/ai/chat-summary`, {
      method: 'POST',
      body: JSON.stringify({ mode }),
    }),
};
