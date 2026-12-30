import type {
  CuratedVaultBundle,
  EncryptedVaultEnvelope,
} from '../types/biodiversity';

export const VAULT_KEY_STORAGE_KEY = 'hk_bioatlas_vault_key_v1';

let activeCryptoKey: CryptoKey | null = null;

function dataUrl(relativePath: string): string {
  const base = import.meta.env.BASE_URL || '/';
  const cleanBase = base.endsWith('/') ? base : `${base}/`;
  const ver =
    typeof __APP_VERSION__ === 'string' && __APP_VERSION__
      ? `?v=${encodeURIComponent(__APP_VERSION__)}`
      : '';
  return `${cleanBase}${relativePath}${ver}`;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function getSubtle(): SubtleCrypto {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('此瀏覽器環境不支援 Web Crypto API');
  }
  return subtle;
}

export async function deriveVaultKeyFromPassphrase(
  passphrase: string,
  saltB64: string,
  iterations = 250000
): Promise<CryptoKey> {
  const subtle = getSubtle();
  const keyMaterial = await subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  const saltBytes = base64ToBytes(saltB64);
  return subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    true,
    ['encrypt', 'decrypt']
  );
}

export async function encryptVaultEnvelope(
  payload: unknown,
  key: CryptoKey,
  saltB64: string,
  iterations = 250000
): Promise<EncryptedVaultEnvelope> {
  const subtle = getSubtle();
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(JSON.stringify(payload));
  const cipherBuf = await subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    data
  );
  return {
    v: 1,
    alg: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iter: iterations,
    salt: saltB64,
    iv: bytesToBase64(iv),
    ct: bytesToBase64(new Uint8Array(cipherBuf)),
  };
}

export async function decryptVaultEnvelope<T>(
  envelope: EncryptedVaultEnvelope,
  key: CryptoKey
): Promise<T> {
  const subtle = getSubtle();
  const iv = base64ToBytes(envelope.iv);
  const ct = base64ToBytes(envelope.ct);
  const plainBuf = await subtle.decrypt(
    { name: 'AES-GCM', iv: iv as BufferSource },
    key,
    ct as BufferSource
  );
  const text = new TextDecoder().decode(plainBuf);
  return JSON.parse(text) as T;
}

async function fetchEnvelope(filename: string): Promise<EncryptedVaultEnvelope> {
  const res = await fetch(dataUrl(`data/${filename}`));
  if (!res.ok) {
    throw new Error(`無法載入加密資料分片 (${filename}: ${res.status})`);
  }
  return (await res.json()) as EncryptedVaultEnvelope;
}

async function persistDerivedKey(key: CryptoKey): Promise<void> {
  try {
    const raw = await getSubtle().exportKey('raw', key);
    localStorage.setItem(VAULT_KEY_STORAGE_KEY, bytesToBase64(new Uint8Array(raw)));
  } catch {
    // ignore storage quota / private mode failures
  }
}

async function loadPersistedKey(): Promise<CryptoKey | null> {
  try {
    const saved = localStorage.getItem(VAULT_KEY_STORAGE_KEY);
    if (!saved) return null;
    const rawBytes = base64ToBytes(saved);
    return await getSubtle().importKey(
      'raw',
      rawBytes as BufferSource,
      { name: 'AES-GCM', length: 256 },
      true,
      ['decrypt']
    );
  } catch {
    return null;
  }
}

export function isVaultUnlocked(): boolean {
  return activeCryptoKey !== null;
}

/**
 * Unlocks the encrypted curated vault using the user's passphrase.
 * Returns the decrypted CuratedVaultBundle if GCM authentication succeeds,
 * or null if the passphrase does not match.
 */
export async function unlockVaultWithPassphrase(
  passphrase: string
): Promise<CuratedVaultBundle | null> {
  const trimmed = passphrase.trim();
  if (!trimmed) return null;
  try {
    const envelope = await fetchEnvelope('vault-curated.enc.json');
    const key = await deriveVaultKeyFromPassphrase(
      trimmed,
      envelope.salt,
      envelope.iter
    );
    const bundle = await decryptVaultEnvelope<CuratedVaultBundle>(envelope, key);
    activeCryptoKey = key;
    await persistDerivedKey(key);
    return bundle;
  } catch {
    return null;
  }
}

/**
 * Silently restores an existing localStorage derived key on app startup.
 * Automatically clears stale/invalid keys if decryption fails.
 */
export async function tryRestoreSavedVault(): Promise<CuratedVaultBundle | null> {
  const key = await loadPersistedKey();
  if (!key) return null;
  try {
    const envelope = await fetchEnvelope('vault-curated.enc.json');
    const bundle = await decryptVaultEnvelope<CuratedVaultBundle>(envelope, key);
    activeCryptoKey = key;
    return bundle;
  } catch {
    lockVault();
    return null;
  }
}

export function lockVault(): void {
  activeCryptoKey = null;
  try {
    localStorage.removeItem(VAULT_KEY_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Fetches and decrypts any secondary biological vault shard using the active in-memory CryptoKey.
 */
export async function fetchDecryptedVaultShard<T>(filename: string): Promise<T> {
  if (!activeCryptoKey) {
    throw new Error('加密金庫尚未解鎖');
  }
  const envelope = await fetchEnvelope(filename);
  return decryptVaultEnvelope<T>(envelope, activeCryptoKey);
}
