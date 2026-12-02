import { sha256Base64Url } from './crypto';

export interface DecodedJwtClaims {
  sub?: string;
  role?: string;
  exp?: number;
  iat?: number;
  iss?: string;
  aud?: string | string[];
  nonce?: string;
  [key: string]: unknown;
}

const PKCE_VERIFIER_KEY = 'fefo_oidc_pkce_verifier';
const OIDC_STATE_KEY = 'fefo_oidc_state';
const OIDC_NONCE_KEY = 'fefo_oidc_nonce';

function decodeBase64Url(segment: string): string {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(segment.length / 4) * 4, '=');
  if (typeof window === 'undefined') {
    return Buffer.from(padded, 'base64').toString('utf8');
  }
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/**
 * Hanya membaca klaim payload JWT untuk inspeksi UI/kedaluwarsa lokal.
 * Verifikasi tanda tangan kriptografis tetap wajib dilakukan sepenuhnya oleh server backend.
 */
export function decodeJwtClaims(token: string | null | undefined): DecodedJwtClaims | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    return JSON.parse(decodeBase64Url(parts[1])) as DecodedJwtClaims;
  } catch {
    return null;
  }
}

export function isJwtExpired(token: string | null | undefined, skewSeconds = 15): boolean {
  const claims = decodeJwtClaims(token);
  if (!claims || typeof claims.exp !== 'number') return false;
  const nowSec = Math.floor(Date.now() / 1000);
  return claims.exp <= nowSec + skewSeconds;
}

export function getJwtRemainingSeconds(token: string | null | undefined): number | null {
  const claims = decodeJwtClaims(token);
  if (!claims || typeof claims.exp !== 'number') return null;
  return Math.max(0, claims.exp - Math.floor(Date.now() / 1000));
}

function randomUrlSafeString(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  let str = '';
  bytes.forEach((b) => {
    str += String.fromCharCode(b);
  });
  return btoa(str).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Menyiapkan parameter OIDC Authorization Code Flow + PKCE (S256) dengan state & nonce anti-CSRF/replay.
 */
export async function createOidcPkceAuthorizeRequest(options: {
  authorizationEndpoint: string;
  clientId: string;
  redirectUri: string;
  scope?: string;
}): Promise<{ url: string; state: string; nonce: string; codeChallenge: string }> {
  const codeVerifier = randomUrlSafeString(48);
  const state = randomUrlSafeString(24);
  const nonce = randomUrlSafeString(24);
  const codeChallenge = await sha256Base64Url(codeVerifier);

  if (typeof window !== 'undefined') {
    window.sessionStorage.setItem(PKCE_VERIFIER_KEY, codeVerifier);
    window.sessionStorage.setItem(OIDC_STATE_KEY, state);
    window.sessionStorage.setItem(OIDC_NONCE_KEY, nonce);
  }

  const url = new URL(options.authorizationEndpoint);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', options.clientId);
  url.searchParams.set('redirect_uri', options.redirectUri);
  url.searchParams.set('scope', options.scope ?? 'openid profile email');
  url.searchParams.set('state', state);
  url.searchParams.set('nonce', nonce);
  url.searchParams.set('code_challenge', codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');

  return {
    url: url.toString(),
    state,
    nonce,
    codeChallenge,
  };
}

export function verifyOidcCallbackState(returnedState: string | null): boolean {
  if (typeof window === 'undefined' || !returnedState) return false;
  const expected = window.sessionStorage.getItem(OIDC_STATE_KEY);
  return Boolean(expected && expected === returnedState);
}
