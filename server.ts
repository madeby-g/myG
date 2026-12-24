import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const FIREBASE_PROJECT_ID = 'gen-lang-client-0038247229';
const ADMIN_EMAIL = 'higarretthere@gmail.com';
const DEFAULT_MUSIC_SERVER_URL = 'https://music.lunalabmedia.dpdns.org';
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

// Cached Google public X.509 certificates for verifying Firebase ID tokens (RS256)
let certCache: { certs: Record<string, string>; expiresAt: number } | null = null;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (certCache && certCache.expiresAt > now) {
    return certCache.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
  );
  if (!resp.ok) {
    throw new Error('Could not fetch Firebase token verification certificates.');
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const match = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = match ? Number(match[1]) : 3600;
  certCache = { certs, expiresAt: now + maxAgeSec * 1000 };
  return certs;
}

interface VerifiedAuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

function base64UrlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedAuthUser> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed auth token.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(base64UrlDecode(headerB64).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token algorithm.');
  }

  const certs = await getFirebasePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Unknown token signing key.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const valid = verifier.verify(certPem, base64UrlDecode(sigB64));
  if (!valid) {
    throw new Error('Invalid token signature.');
  }

  const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as {
    iss?: string;
    aud?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  };
  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) {
    throw new Error('Invalid token issuer.');
  }
  if (payload.aud !== FIREBASE_PROJECT_ID) {
    throw new Error('Invalid token audience.');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Invalid token subject.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Token expired.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 60) {
    throw new Error('Invalid token issue time.');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email.toLowerCase() : '',
    emailVerified: payload.email_verified === true,
  };
}

interface AuthedRequest extends Request {
  authUser?: VerifiedAuthUser;
}

async function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  try {
    req.authUser = await verifyFirebaseIdToken(token);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired sign-in token.' });
  }
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  const user = req.authUser;
  if (!user || !user.emailVerified || user.email !== ADMIN_EMAIL) {
    res.status(403).json({ error: 'Admin access required.' });
    return;
  }
  next();
}

function cleanRawUrl(raw: string): string {
  let cleaned = raw.trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  return cleaned.replace(/\/+$/, '');
}

function normalizeUrlCandidate(raw: string): string {
  const cleaned = cleanRawUrl(raw);
  if (!cleaned) return '';
  // If a bare domain like "music.lunalabmedia.dpdns.org" was provided without a scheme, assume https://
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(cleaned) && !cleaned.includes(' ') && cleaned.includes('.')) {
    return `https://${cleaned}`;
  }
  return cleaned;
}

function parseUrlSafely(raw: string): URL | null {
  const candidate = normalizeUrlCandidate(raw);
  if (!candidate) return null;
  try {
    return new URL(candidate);
  } catch {
    return null;
  }
}

function getConfiguredNavidrome(): {
  url: string;
  adminUser: string;
  adminPass: string;
} | null {
  const url = cleanRawUrl(process.env.NAVIDROME_URL || '');
  const adminUser = (process.env.NAVIDROME_ADMIN_USER || '').trim();
  const adminPass = process.env.NAVIDROME_ADMIN_PASS || '';
  if (!url || !adminUser || !adminPass) return null;
  return { url, adminUser, adminPass };
}

function isBlockedHostname(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (
    h === 'localhost' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h === '[::1]' ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h === 'metadata.google.internal'
  ) {
    return true;
  }
  const ipv4 = h.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  if (h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80')) {
    return true;
  }
  return false;
}

function validateNavidromeUrl(rawUrl: string): string {
  const parsed = parseUrlSafely(rawUrl);
  if (!parsed) {
    throw new Error('Enter a valid tunesbyG server URL (for example, https://music.lunalabmedia.dpdns.org).');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Music server URL must start with https:// or http://.');
  }

  const configuredParsed = parseUrlSafely(process.env.NAVIDROME_URL || '');
  const matchesConfigured =
    configuredParsed !== null &&
    parsed.origin.toLowerCase() === configuredParsed.origin.toLowerCase();

  if (!matchesConfigured && isBlockedHostname(parsed.hostname)) {
    throw new Error('Private or loopback server addresses are not permitted.');
  }

  return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
}

interface NavidromeAuthResponse {
  token: string;
  id: string;
  username: string;
  name?: string;
  email?: string;
  isAdmin?: boolean;
  subsonicSalt?: string;
  subsonicToken?: string;
}

async function navidromeLogin(
  baseUrl: string,
  username: string,
  password: string,
): Promise<NavidromeAuthResponse> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const resp = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
      signal: controller.signal,
    });
    if (resp.status === 401 || resp.status === 403) {
      throw new Error('Incorrect tunesbyG username or password.');
    }
    if (!resp.ok) {
      throw new Error(`Music server responded with status ${resp.status}.`);
    }
    const data = (await resp.json()) as NavidromeAuthResponse;
    if (!data.token || !data.username) {
      throw new Error('Unexpected response from tunesbyG login.');
    }
    return data;
  } finally {
    clearTimeout(timeout);
  }
}

async function fetchSubsonicLibrarySummary(
  baseUrl: string,
  username: string,
  authResp: NavidromeAuthResponse,
): Promise<string> {
  try {
    const params = new URLSearchParams({
      u: username,
      v: '1.16.1',
      c: 'myG',
      f: 'json',
    });
    if (authResp.subsonicToken && authResp.subsonicSalt) {
      params.set('t', authResp.subsonicToken);
      params.set('s', authResp.subsonicSalt);
    } else {
      return `Connected as ${username}`;
    }

    const [plResp, stResp] = await Promise.all([
      fetch(`${baseUrl}/rest/getPlaylists.view?${params.toString()}`),
      fetch(`${baseUrl}/rest/getStarred2.view?${params.toString()}`),
    ]);

    let playlistCount = 0;
    let starredSongs = 0;
    let starredAlbums = 0;

    if (plResp.ok) {
      const plJson = (await plResp.json()) as {
        'subsonic-response'?: { playlists?: { playlist?: unknown[] } };
      };
      playlistCount = plJson['subsonic-response']?.playlists?.playlist?.length || 0;
    }
    if (stResp.ok) {
      const stJson = (await stResp.json()) as {
        'subsonic-response'?: {
          starred2?: { song?: unknown[]; album?: unknown[] };
        };
      };
      starredSongs = stJson['subsonic-response']?.starred2?.song?.length || 0;
      starredAlbums = stJson['subsonic-response']?.starred2?.album?.length || 0;
    }

    return `${playlistCount} playlists · ${starredSongs} starred tracks · ${starredAlbums} albums`;
  } catch {
    return `Connected to tunesbyG as ${username}`;
  }
}

function generateTempPassword(): string {
  return `MyG-${crypto.randomBytes(9).toString('base64url')}`;
}

async function createApp() {
  const app = express();
  const allowedOrigins = new Set(
    (process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((origin) => origin.trim().replace(/\/+$/, ''))
      .filter(Boolean),
  );
  if (allowedOrigins.size > 0) {
    app.use('/api', (req: Request, res: Response, next: NextFunction) => {
      const origin = (req.headers.origin || '').replace(/\/+$/, '');
      if (origin && allowedOrigins.has(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      }
      if (req.method === 'OPTIONS') {
        res.status(origin && allowedOrigins.has(origin) ? 204 : 403).end();
        return;
      }
      next();
    });
  }
  app.use(express.json({ limit: '64kb' }));

  // Check whether server-side Navidrome automation secrets are configured (admin only).
  app.get('/api/navidrome/status', requireAuth, requireAdmin, async (_req: AuthedRequest, res: Response) => {
    const cfg = getConfiguredNavidrome();
    if (!cfg) {
      res.json({ configured: false, url: null, reachable: false });
      return;
    }
    let reachable = false;
    let host: string | null = parseUrlSafely(cfg.url)?.host ?? null;
    let errorMessage: string | undefined;
    try {
      const base = validateNavidromeUrl(cfg.url);
      host = parseUrlSafely(base)?.host ?? host;
      await navidromeLogin(base, cfg.adminUser, cfg.adminPass);
      reachable = true;
    } catch (error) {
      reachable = false;
      errorMessage = error instanceof Error ? error.message : 'Invalid NAVIDROME_URL or credentials.';
    }
    res.json({
      configured: true,
      url: host,
      reachable,
      ...(errorMessage ? { error: errorMessage } : {}),
    });
  });

  // Return just the default music server host (non-secret) so the Music link form knows if URL is pre-configured.
  app.get('/api/navidrome/public-info', requireAuth, (_req: AuthedRequest, res: Response) => {
    const parsed = parseUrlSafely((process.env.NAVIDROME_URL || '').trim() || DEFAULT_MUSIC_SERVER_URL);
    if (!parsed || (parsed.protocol !== 'https:' && parsed.protocol !== 'http:')) {
      res.json({ defaultServerConfigured: false, defaultHost: null });
      return;
    }
    res.json({ defaultServerConfigured: true, defaultHost: parsed.host });
  });

  // Verify a user's real tunesbyG login and return library summary.
  app.post('/api/navidrome/link-login', requireAuth, async (req: AuthedRequest, res: Response) => {
    const body = req.body as {
      serverUrl?: unknown;
      username?: unknown;
      password?: unknown;
    };
    const username = typeof body.username === 'string' ? body.username.trim().slice(0, 80) : '';
    const password = typeof body.password === 'string' ? body.password.slice(0, 200) : '';
    const requestedUrl = typeof body.serverUrl === 'string' ? body.serverUrl.trim() : '';

    if (!username || !password) {
      res.status(400).json({ error: 'Enter both your tunesbyG username and password.' });
      return;
    }

    const fallbackUrl = (process.env.NAVIDROME_URL || '').trim() || DEFAULT_MUSIC_SERVER_URL;
    const rawUrl = requestedUrl || fallbackUrl;
    if (!rawUrl) {
      res.status(400).json({
        error: 'Enter your tunesbyG server URL (e.g. https://music.lunalabmedia.dpdns.org).',
      });
      return;
    }

    let baseUrl: string;
    try {
      baseUrl = validateNavidromeUrl(rawUrl);
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : 'Invalid server URL.' });
      return;
    }

    try {
      const authResp = await navidromeLogin(baseUrl, username, password);
      const librarySummary = await fetchSubsonicLibrarySummary(
        baseUrl,
        authResp.username,
        authResp,
      );
      res.json({
        navidromeUserId: authResp.id,
        username: authResp.username,
        name: authResp.name || authResp.username,
        email: authResp.email || '',
        serverUrl: baseUrl,
        serverHost: parseUrlSafely(baseUrl)?.host ?? baseUrl,
        librarySummary,
      });
    } catch (error) {
      res.status(401).json({
        error: error instanceof Error ? error.message : 'Could not verify tunesbyG login.',
      });
    }
  });

  // Admin-only automation: create a real tunesbyG user account using server-side admin credentials.
  app.post(
    '/api/navidrome/provision-user',
    requireAuth,
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      const cfg = getConfiguredNavidrome();
      if (!cfg) {
        res.status(503).json({
          error:
            'Music server admin secrets are not configured yet. Set them in Settings → Secrets.',
        });
        return;
      }

      const body = req.body as {
        username?: unknown;
        name?: unknown;
        email?: unknown;
        password?: unknown;
      };
      const rawUsername = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
      const username = rawUsername.replace(/[^a-z0-9._-]/g, '').slice(0, 40);
      const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : username;
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 160) : '';
      const providedPassword = typeof body.password === 'string' ? body.password.trim() : '';

      if (username.length < 2) {
        res.status(400).json({ error: 'Username must be at least 2 characters.' });
        return;
      }

      const tempPassword = providedPassword.length >= 6 ? providedPassword.slice(0, 128) : generateTempPassword();

      let baseUrl: string;
      try {
        baseUrl = validateNavidromeUrl(cfg.url);
      } catch (error) {
        res.status(500).json({ error: error instanceof Error ? error.message : 'Invalid NAVIDROME_URL.' });
        return;
      }

      const CODY_EMAIL = 'reynoldsc17@gmail.com';
      const targetLibraryName =
        email === CODY_EMAIL ? "Cody's Music Library" : 'Music Library';

      try {
        const adminAuth = await navidromeLogin(baseUrl, cfg.adminUser, cfg.adminPass);
        const authHeaders = {
          'Content-Type': 'application/json',
          'x-nd-authorization': `Bearer ${adminAuth.token}`,
        };

        // Fetch available Navidrome libraries so we only grant the intended library.
        const libResp = await fetch(`${baseUrl}/api/library`, {
          method: 'GET',
          headers: authHeaders,
        });

        let targetLibraryId: number | null = null;
        if (libResp.ok) {
          const libs = (await libResp.json()) as Array<{ id?: number; name?: string }>;
          const matched = libs.find(
            (lib) =>
              typeof lib.name === 'string' &&
              lib.name.trim().toLowerCase() === targetLibraryName.toLowerCase(),
          );
          if (!matched || typeof matched.id !== 'number') {
            res.status(422).json({
              error: `Could not find the music library "${targetLibraryName}". Verify the library name on the server before adding this user.`,
            });
            return;
          }
          targetLibraryId = matched.id;
        } else {
          res.status(502).json({
            error: `Could not verify music libraries (status ${libResp.status}) to restrict access to "${targetLibraryName}".`,
          });
          return;
        }

        const createResp = await fetch(`${baseUrl}/api/user`, {
          method: 'POST',
          headers: authHeaders,
          body: JSON.stringify({
            userName: username,
            name: name || username,
            email,
            password: tempPassword,
            isAdmin: false,
            libraryIds: [targetLibraryId],
          }),
        });

        if (createResp.status === 409) {
          res.json({
            created: false,
            alreadyExists: true,
            username,
            email,
            assignedLibrary: targetLibraryName,
            serverUrl: baseUrl,
            serverHost: parseUrlSafely(baseUrl)?.host ?? baseUrl,
          });
          return;
        }

        if (!createResp.ok) {
          const text = await createResp.text().catch(() => '');
          res.status(502).json({
            error: `Music server rejected user creation (${createResp.status}): ${text.slice(0, 160) || 'check admin credentials'}`,
          });
          return;
        }

        res.json({
          created: true,
          alreadyExists: false,
          username,
          name: name || username,
          email,
          tempPassword,
          assignedLibrary: targetLibraryName,
          serverUrl: baseUrl,
          serverHost: parseUrlSafely(baseUrl)?.host ?? baseUrl,
        });
      } catch (error) {
        res.status(502).json({
          error: error instanceof Error ? error.message : 'Failed to connect to tunesbyG server.',
        });
      }
    },
  );

  // Vite middleware in dev, static dist in production
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('App build not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`myG server listening on port ${PORT}`);
  });
}

void createApp();
