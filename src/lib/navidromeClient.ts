import { auth } from './firebase';

export interface NavidromeAdminStatus {
  configured: boolean;
  url: string | null;
  reachable: boolean;
  error?: string;
}

export interface NavidromePublicInfo {
  defaultServerConfigured: boolean;
  defaultHost: string | null;
}

export interface NavidromeLinkResult {
  navidromeUserId: string;
  username: string;
  name: string;
  email: string;
  serverUrl: string;
  serverHost: string;
  librarySummary: string;
}

export interface NavidromeProvisionResult {
  created: boolean;
  alreadyExists: boolean;
  username: string;
  name?: string;
  email: string;
  tempPassword?: string;
  assignedLibrary?: string;
  serverUrl?: string;
  serverHost: string;
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

function apiUrl(route: string): string {
  return `${API_BASE}${route}`;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) throw new Error('You must be signed in.');
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

const STATIC_HOST_MESSAGE =
  'tunesbyG account automation is unavailable on static hosting (GitHub Pages). Host the myG server backend and set VITE_API_BASE_URL to enable it.';

async function parseApiError(resp: Response): Promise<string> {
  const contentType = resp.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    try {
      const data = (await resp.json()) as { error?: string };
      if (data.error) return data.error;
    } catch {
      // ignore json parse failure
    }
  }
  if (!API_BASE && (resp.status === 404 || resp.status === 405 || contentType.includes('text/html'))) {
    return STATIC_HOST_MESSAGE;
  }
  return `Request failed (${resp.status}).`;
}

async function parseJsonResponse<T>(resp: Response): Promise<T> {
  const contentType = resp.headers.get('content-type') || '';
  if (!resp.ok) {
    throw new Error(await parseApiError(resp));
  }
  if (!contentType.includes('application/json')) {
    throw new Error(STATIC_HOST_MESSAGE);
  }
  return (await resp.json()) as T;
}

export async function fetchNavidromePublicInfo(): Promise<NavidromePublicInfo> {
  try {
    const headers = await getAuthHeaders();
    const resp = await fetch(apiUrl('/api/navidrome/public-info'), { headers });
    const contentType = resp.headers.get('content-type') || '';
    if (!resp.ok || !contentType.includes('application/json')) {
      return { defaultServerConfigured: false, defaultHost: null };
    }
    return (await resp.json()) as NavidromePublicInfo;
  } catch {
    return { defaultServerConfigured: false, defaultHost: null };
  }
}

export async function fetchNavidromeAdminStatus(): Promise<NavidromeAdminStatus> {
  const headers = await getAuthHeaders();
  const resp = await fetch(apiUrl('/api/navidrome/status'), { headers });
  return parseJsonResponse<NavidromeAdminStatus>(resp);
}

export async function verifyAndLinkNavidrome(input: {
  serverUrl?: string;
  username: string;
  password: string;
}): Promise<NavidromeLinkResult> {
  const headers = await getAuthHeaders();
  const resp = await fetch(apiUrl('/api/navidrome/link-login'), {
    method: 'POST',
    headers,
    body: JSON.stringify(input),
  });
  return parseJsonResponse<NavidromeLinkResult>(resp);
}

export async function provisionNavidromeUser(input: {
  username: string;
  name: string;
  email: string;
}): Promise<NavidromeProvisionResult> {
  const headers = await getAuthHeaders();
  const resp = await fetch(apiUrl('/api/navidrome/provision-user'), {
    method: 'POST',
    headers,
    body: JSON.stringify(input),
  });
  return parseJsonResponse<NavidromeProvisionResult>(resp);
}
