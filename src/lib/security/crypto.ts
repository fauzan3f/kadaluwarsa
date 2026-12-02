const STORAGE_KEY_MATERIAL = 'fefo_session_aes_key_jwk';

export function isSecureTransportUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'https:') return true;
    // Izinkan HTTP hanya untuk pengembangan lokal
    return parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

export async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function sha256Base64Url(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-256', data);
  let binary = '';
  new Uint8Array(digest).forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function getOrCreateSessionAesKey(): Promise<CryptoKey | null> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) return null;
  try {
    const existing = window.sessionStorage.getItem(STORAGE_KEY_MATERIAL);
    if (existing) {
      const jwk = JSON.parse(existing) as JsonWebKey;
      return await window.crypto.subtle.importKey('jwk', jwk, { name: 'AES-GCM' }, true, [
        'encrypt',
        'decrypt',
      ]);
    }
    const key = await window.crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, [
      'encrypt',
      'decrypt',
    ]);
    const exported = await window.crypto.subtle.exportKey('jwk', key);
    window.sessionStorage.setItem(STORAGE_KEY_MATERIAL, JSON.stringify(exported));
    return key;
  } catch {
    return null;
  }
}

/**
 * Mengenkripsi payload sensitif di sisi peramban memakai Web Crypto AES-256-GCM sebelum disimpan
 * atau untuk demonstrasi perlindungan data at-rest sementara.
 */
export async function encryptAesGcm(plaintext: string): Promise<string> {
  const key = await getOrCreateSessionAesKey();
  if (!key) return plaintext;

  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);
  const encoded = new TextEncoder().encode(plaintext);
  const cipherBuffer = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  const cipherBytes = new Uint8Array(cipherBuffer);

  const combined = new Uint8Array(iv.length + cipherBytes.length);
  combined.set(iv, 0);
  combined.set(cipherBytes, iv.length);

  let binary = '';
  combined.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return `aes256gcm:${btoa(binary)}`;
}

export async function decryptAesGcm(payload: string): Promise<string | null> {
  if (!payload.startsWith('aes256gcm:')) return payload;
  const key = await getOrCreateSessionAesKey();
  if (!key) return null;

  try {
    const b64 = payload.slice('aes256gcm:'.length);
    const binary = atob(b64);
    const combined = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const iv = combined.slice(0, 12);
    const cipherBytes = combined.slice(12);
    const plainBuffer = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      cipherBytes
    );
    return new TextDecoder().decode(plainBuffer);
  } catch {
    return null;
  }
}
