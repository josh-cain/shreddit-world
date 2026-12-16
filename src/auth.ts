/**
 * Rider login with Auth0 (OpenID Connect, authorization code flow + PKCE).
 *
 * Flow: GET /login -> Auth0 Universal Login -> GET /callback?code&state
 *   -> exchange the code at Auth0's token endpoint (with client secret + PKCE verifier)
 *   -> check the ID token claims -> upsert the rider in D1 -> set a signed session cookie.
 *
 * The ID token comes straight from Auth0's token endpoint over TLS, using our client
 * secret, so per OpenID Connect Core 3.1.3.7 (step 6) TLS server validation stands in
 * for checking the token's signature. We still check iss, aud, exp and nonce.
 */
import type { Context } from 'hono';
import { deleteCookie, getSignedCookie, setSignedCookie } from 'hono/cookie';
import type { CookieOptions } from 'hono/utils/cookie';

export interface AuthEnv {
  AUTH0_DOMAIN?: string;
  AUTH0_CLIENT_ID?: string;
  AUTH0_CLIENT_SECRET?: string;
  SESSION_SECRET?: string;
}

/** What the session cookie holds about the logged-in rider. */
export interface SessionUser {
  /** Our users.id */
  id: number;
  /** Auth0 subject, e.g. "auth0|abc123" or "google-oauth2|123" */
  sub: string;
  email: string | null;
  name: string | null;
  /** Auth0 RBAC roles from the ID token's ROLES_CLAIM, as of the rider's last login. */
  roles: string[];
}

/**
 * Namespaced custom claim that the "Add roles to tokens" post-login Action puts on the
 * ID token (see docs/auth0.md). Its value is the user's Auth0 role names.
 */
export const ROLES_CLAIM = 'https://shreddit.world/roles';
/** Auth0 role that unlocks the organizer dashboard at /admin. */
export const ADMIN_ROLE = 'admin';

export function isAdmin(user: SessionUser | null | undefined): boolean {
  return !!user?.roles.includes(ADMIN_ROLE);
}

export interface Auth0Profile {
  sub: string;
  email: string | null;
  email_verified: boolean;
  name: string | null;
  given_name: string | null;
  family_name: string | null;
  roles: string[];
}

export interface AuthConfig {
  domain: string;
  clientId: string;
  clientSecret: string;
  sessionSecret: string;
}

export const SESSION_COOKIE = 'sw_session';
const TXN_COOKIE = 'sw_auth_txn';
export const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
const TXN_TTL_SECONDS = 10 * 60;

/** Returns the Auth0 settings, or null if any are missing (login is then disabled). */
export function authConfig(env: AuthEnv): AuthConfig | null {
  const domain = env.AUTH0_DOMAIN?.trim().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  if (!domain || !env.AUTH0_CLIENT_ID || !env.AUTH0_CLIENT_SECRET || !env.SESSION_SECRET) return null;
  return { domain, clientId: env.AUTH0_CLIENT_ID, clientSecret: env.AUTH0_CLIENT_SECRET, sessionSecret: env.SESSION_SECRET };
}

function cookieOptions(c: Context, maxAge: number): CookieOptions {
  return {
    path: '/',
    httpOnly: true,
    // `secure` on everything but plain-http localhost (npm run dev).
    secure: new URL(c.req.url).protocol === 'https:',
    sameSite: 'Lax',
    maxAge,
  };
}

// ---------- small encoding helpers ----------

function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecode(s: string): Uint8Array {
  const pad = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  const bin = atob(pad);
  return Uint8Array.from(bin, (ch) => ch.charCodeAt(0));
}

const encodeJson = (v: unknown) => b64url(new TextEncoder().encode(JSON.stringify(v)));
function decodeJson<T>(s: string): T | null {
  try {
    return JSON.parse(new TextDecoder().decode(b64urlDecode(s))) as T;
  } catch {
    return null;
  }
}

function randomToken(bytes = 32): string {
  return b64url(crypto.getRandomValues(new Uint8Array(bytes)));
}

async function pkceChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return b64url(new Uint8Array(digest));
}

/** Only allow same-site relative paths as post-login destinations. */
export function safeReturnTo(value: string | undefined | null): string {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return '/';
  // Don't bounce back into the login flow itself.
  if (/^\/(login|callback|logout)(?:[/?#]|$)/.test(value)) return '/';
  return value.slice(0, 500);
}

// ---------- session ----------

interface SessionPayload extends SessionUser {
  exp: number;
}

/** The (unsigned) cookie payload for a session. Exported for tests. */
export function sessionCookieValue(user: SessionUser, now = Date.now()): string {
  const payload: SessionPayload = { ...user, exp: Math.floor(now / 1000) + SESSION_TTL_SECONDS };
  return encodeJson(payload);
}

export async function startSession(c: Context, cfg: AuthConfig, user: SessionUser): Promise<void> {
  await setSignedCookie(c, SESSION_COOKIE, sessionCookieValue(user), cfg.sessionSecret, cookieOptions(c, SESSION_TTL_SECONDS));
}

export async function readSession(c: Context, env: AuthEnv): Promise<SessionUser | null> {
  if (!env.SESSION_SECRET) return null;
  const raw = await getSignedCookie(c, env.SESSION_SECRET, SESSION_COOKIE);
  if (!raw) return null;
  const p = decodeJson<SessionPayload>(raw);
  if (!p || typeof p.id !== 'number' || typeof p.sub !== 'string' || typeof p.exp !== 'number') return null;
  if (p.exp * 1000 < Date.now()) return null;
  const roles = Array.isArray(p.roles) ? p.roles.filter((r): r is string => typeof r === 'string') : [];
  return { id: p.id, sub: p.sub, email: p.email ?? null, name: p.name ?? null, roles };
}

export function endSession(c: Context): void {
  deleteCookie(c, SESSION_COOKIE, { path: '/', secure: new URL(c.req.url).protocol === 'https:' });
}

// ---------- login / callback / logout ----------

interface Txn {
  state: string;
  nonce: string;
  verifier: string;
  returnTo: string;
}

/** Builds the Auth0 /authorize URL and stores state, nonce and PKCE verifier in a short-lived signed cookie. */
export async function beginLogin(c: Context, cfg: AuthConfig, returnTo: string): Promise<string> {
  const txn: Txn = { state: randomToken(), nonce: randomToken(), verifier: randomToken(48), returnTo: safeReturnTo(returnTo) };
  await setSignedCookie(c, TXN_COOKIE, encodeJson(txn), cfg.sessionSecret, cookieOptions(c, TXN_TTL_SECONDS));
  const url = new URL(`https://${cfg.domain}/authorize`);
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: cfg.clientId,
    redirect_uri: callbackUrl(c),
    scope: 'openid profile email',
    state: txn.state,
    nonce: txn.nonce,
    code_challenge: await pkceChallenge(txn.verifier),
    code_challenge_method: 'S256',
  }).toString();
  return url.toString();
}

export function callbackUrl(c: Context): string {
  return new URL('/callback', c.req.url).toString();
}

export class LoginError extends Error {}

/** Validates the callback, exchanges the code and returns the rider's Auth0 profile plus where to send them. */
export async function finishLogin(c: Context, cfg: AuthConfig): Promise<{ profile: Auth0Profile; returnTo: string }> {
  const rawTxn = await getSignedCookie(c, cfg.sessionSecret, TXN_COOKIE);
  deleteCookie(c, TXN_COOKIE, { path: '/', secure: new URL(c.req.url).protocol === 'https:' });
  const txn = rawTxn ? decodeJson<Txn>(rawTxn) : null;
  if (!txn) throw new LoginError('Your login session expired. Please try again.');

  const error = c.req.query('error');
  if (error) throw new LoginError(c.req.query('error_description') || 'Login was cancelled.');

  const code = c.req.query('code');
  const state = c.req.query('state');
  if (!code || !state || state !== txn.state) throw new LoginError('Login could not be verified. Please try again.');

  const res = await fetch(`https://${cfg.domain}/oauth/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      code,
      code_verifier: txn.verifier,
      redirect_uri: callbackUrl(c),
    }),
  });
  if (!res.ok) {
    console.error('Auth0 token exchange failed', res.status, await res.text().catch(() => ''));
    throw new LoginError('Login failed. Please try again.');
  }
  const tokens = await res.json<{ id_token?: string }>();
  if (!tokens.id_token) throw new LoginError('Login failed. Please try again.');

  const claims = decodeJson<Record<string, unknown>>(tokens.id_token.split('.')[1] ?? '');
  const now = Math.floor(Date.now() / 1000);
  const aud = claims?.aud;
  if (
    !claims ||
    claims.iss !== `https://${cfg.domain}/` ||
    !(aud === cfg.clientId || (Array.isArray(aud) && aud.includes(cfg.clientId))) ||
    typeof claims.exp !== 'number' ||
    claims.exp + 60 < now ||
    claims.nonce !== txn.nonce ||
    typeof claims.sub !== 'string' ||
    !claims.sub
  ) {
    throw new LoginError('Login could not be verified. Please try again.');
  }
  const s = (k: string) => (typeof claims[k] === 'string' && claims[k] ? (claims[k] as string) : null);
  const rawRoles = claims[ROLES_CLAIM];
  const roles = Array.isArray(rawRoles) ? rawRoles.filter((r): r is string => typeof r === 'string').slice(0, 50) : [];
  return {
    profile: {
      sub: claims.sub,
      email: s('email')?.toLowerCase() ?? null,
      email_verified: claims.email_verified === true,
      name: s('name'),
      given_name: s('given_name'),
      family_name: s('family_name'),
      roles,
    },
    returnTo: txn.returnTo,
  };
}

/** Auth0 logout URL that clears the Auth0 session too, then returns to our home page. */
export function logoutUrl(c: Context, cfg: AuthConfig): string {
  const url = new URL(`https://${cfg.domain}/v2/logout`);
  url.search = new URLSearchParams({ client_id: cfg.clientId, returnTo: new URL('/', c.req.url).toString() }).toString();
  return url.toString();
}
