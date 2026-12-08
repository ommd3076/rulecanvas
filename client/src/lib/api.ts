import type {
  CompilerReport,
  DriftReport,
  EvaluationRun,
  Policy,
  PolicyVersion,
  User,
  UserRole,
} from './types';

export class ApiError extends Error {
  status: number;
  code: string;
  details?: any;

  constructor(message: string, status = 500, code = 'API_ERROR', details?: any) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(
      data?.error?.message || `Request failed (${res.status})`,
      res.status,
      data?.error?.code || 'API_ERROR',
      data?.error?.details
    );
  }
  return data as T;
}

export const api = {
  auth: {
    me: () =>
      request<{
        ok: boolean;
        user: User;
        authMethod: string;
        sessionId: string | null;
        sessionExpiresAt: string | null;
      }>('/api/v1/auth/me'),
    login: (email: string, password: string) =>
      request<{ ok: boolean; user: User; jwtToken: string; sessionId: string }>(
        '/api/v1/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        }
      ),
    register: (payload: { name: string; email: string; password: string; department?: string }) =>
      request<{ ok: boolean; user: User; jwtToken: string; sessionId: string }>(
        '/api/v1/auth/register',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      ),
    logout: () => request<{ ok: boolean }>('/api/v1/auth/logout', { method: 'POST' }),
    mintToken: (scope = 'evaluate:all') =>
      request<{
        ok: boolean;
        token: string;
        expiresIn: string;
        issuer: string;
        subject: string;
        role: string;
        scope: string;
      }>('/api/v1/auth/token', {
        method: 'POST',
        body: JSON.stringify({ scope }),
      }),
  },

  policies: {
    list: () => request<{ ok: boolean; policies: Policy[] }>('/api/v1/policies'),
    get: (id: string) =>
      request<{ ok: boolean; policy: Policy; versions: PolicyVersion[] }>(
        `/api/v1/policies/${id}`
      ),
    create: (payload: Partial<Policy>) =>
      request<{ ok: boolean; policy: Policy; compileReport: CompilerReport }>(
        '/api/v1/policies',
        {
          method: 'POST',
          body: JSON.stringify(payload),
        }
      ),
    update: (id: string, payload: Partial<Policy>) =>
      request<{ ok: boolean; policy: Policy; compileReport: CompilerReport }>(
        `/api/v1/policies/${id}`,
        {
          method: 'PUT',
          body: JSON.stringify(payload),
        }
      ),
    compile: (id: string, publish = false, releaseNotes = '') =>
      request<{
        ok: boolean;
        policy: Policy;
        compileReport: CompilerReport;
        publishedVersion: PolicyVersion | null;
      }>(`/api/v1/policies/${id}/compile`, {
        method: 'POST',
        body: JSON.stringify({ publish, releaseNotes }),
      }),
    testDraft: (id: string, inputPayload: Record<string, any>) =>
      request<{ ok: boolean; result: any }>(`/api/v1/policies/${id}/test`, {
        method: 'POST',
        body: JSON.stringify({ inputPayload }),
      }),
    drift: (id: string, baselineVersion: number | 'draft', candidateVersion: number | 'draft') =>
      request<{
        ok: boolean;
        policy: { id: string; name: string; slug: string };
        baseline: { label: string; versionRef: number | string; sha256Hash: string | null };
        candidate: { label: string; versionRef: number | string; sha256Hash: string | null };
        report: DriftReport;
      }>(`/api/v1/policies/${id}/drift`, {
        method: 'POST',
        body: JSON.stringify({ baselineVersion, candidateVersion }),
      }),
  },

  audit: {
    list: (params: Record<string, string> = {}) => {
      const qs = new URLSearchParams(params).toString();
      return request<{
        ok: boolean;
        runs: EvaluationRun[];
        totals: {
          totalDecisions: number;
          approvedCount: number;
          escalatedCount: number;
          blockedCount: number;
          pendingReviews: number;
        };
        dailySeries: Array<{
          date: string;
          approved: number;
          escalated: number;
          blocked: number;
          total: number;
        }>;
      }>(`/api/v1/audit${qs ? `?${qs}` : ''}`);
    },
  },

  reviews: {
    list: (slug = 'all') =>
      request<{
        ok: boolean;
        items: EvaluationRun[];
        counts: {
          PENDING_REVIEW: number;
          INFO_REQUESTED: number;
          APPROVED: number;
          REJECTED: number;
        };
      }>(`/api/v1/reviews?slug=${encodeURIComponent(slug)}`),
    adjudicate: (
      id: string,
      decision: 'APPROVED' | 'REJECTED' | 'INFO_REQUESTED',
      reviewerNote: string
    ) =>
      request<{ ok: boolean; item: EvaluationRun }>(`/api/v1/reviews/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ decision, reviewerNote }),
      }),
  },

  users: {
    list: () =>
      request<{
        ok: boolean;
        users: User[];
        activeSessions: Array<{
          sessionId: string;
          expires: string;
          passportUserId: string | null;
          isCurrentSession: boolean;
        }>;
        rateLimits: Record<string, { windowMs: number; limit: number; scope: string }>;
      }>('/api/v1/users'),
    updateRole: (id: string, role: UserRole, active?: boolean) =>
      request<{ ok: boolean; user: User }>(`/api/v1/users/${id}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role, ...(typeof active === 'boolean' ? { active } : {}) }),
      }),
  },

  evaluateLiveJwt: async (slug: string, jwtToken: string, inputPayload: Record<string, any>) => {
    const res = await fetch(`/api/v1/evaluate/${slug}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${jwtToken}`,
      },
      body: JSON.stringify({ inputPayload }),
    });
    const rateLimitHeader = res.headers.get('RateLimit') || res.headers.get('ratelimit');
    const data = await res.json().catch(() => ({}));
    return {
      status: res.status,
      ok: res.ok,
      rateLimitHeader,
      data,
    };
  },

  health: () =>
    request<{
      ok: boolean;
      service: string;
      version: string;
      timestamp: string;
      rateLimits: Record<string, { windowMs: number; limit: number; scope: string }>;
    }>('/api/v1/health'),
};
