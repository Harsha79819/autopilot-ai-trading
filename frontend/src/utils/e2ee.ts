/**
 * Client-Side End-to-End Encryption (E2EE) using Web Crypto API (PBKDF2 + AES-256-GCM).
 * Passphrase never leaves the browser. Server only stores base64 ciphertext.
 */

const E2EE_PREFIX = 'E2EEv1:';

async function deriveAesKey(passphrase: string, salt: Uint8Array): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: 100_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export function isEncryptedText(value: string): boolean {
  return typeof value === 'string' && value.startsWith(E2EE_PREFIX);
}

export async function encryptNoteE2EE(plaintext: string, passphrase: string): Promise<string> {
  if (!plaintext || !passphrase) return plaintext;
  if (isEncryptedText(plaintext)) return plaintext;
  const enc = new TextEncoder();
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveAesKey(passphrase, salt);
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    enc.encode(plaintext)
  );
  const combined = new Uint8Array(salt.length + iv.length + ciphertext.byteLength);
  combined.set(salt, 0);
  combined.set(iv, salt.length);
  combined.set(new Uint8Array(ciphertext), salt.length + iv.length);
  let binary = '';
  for (let i = 0; i < combined.length; i++) {
    binary += String.fromCharCode(combined[i]);
  }
  return `${E2EE_PREFIX}${btoa(binary)}`;
}

export async function decryptNoteE2EE(payload: string, passphrase: string): Promise<string> {
  if (!isEncryptedText(payload)) return payload;
  if (!passphrase) return '🔒 Encrypted Note (Enter E2EE Passphrase to unlock)';
  try {
    const raw = atob(payload.slice(E2EE_PREFIX.length));
    const bytes = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) {
      bytes[i] = raw.charCodeAt(i);
    }
    const salt = bytes.slice(0, 16);
    const iv = bytes.slice(16, 28);
    const ciphertext = bytes.slice(28);
    const key = await deriveAesKey(passphrase, salt);
    const decrypted = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      ciphertext
    );
    return new TextDecoder().decode(decrypted);
  } catch {
    return '🔒 Encrypted Note (Wrong E2EE Passphrase)';
  }
}
