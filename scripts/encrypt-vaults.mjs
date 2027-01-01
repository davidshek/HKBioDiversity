/**
 * AES-256-GCM + PBKDF2-SHA256 Static Vault Encryptor for HK BioAtlas v2.4.0
 *
 * Reads plaintext biological JSON files from gitignored `data-raw/vault-source/`
 * and writes authenticated ciphertext envelopes to `public/data/vault-*.enc.json`,
 * removing any plaintext JSON shards from `public/data/`.
 *
 * Passphrase is NEVER hardcoded: provide via `BIOATLAS_VAULT_KEY` environment variable
 * (or `--passphrase-file <path>`).
 *
 * Uses strictly relative paths from project root (zero hardcoded local paths).
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { webcrypto } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

const SOURCE_DIR = path.join(PROJECT_ROOT, 'data-raw', 'vault-source');
const OUT_DIR = path.join(PROJECT_ROOT, 'public', 'data');

const PBKDF2_ITERATIONS = 250000;

const VAULT_FILES = [
  { src: 'curated-bundle.json', out: 'vault-curated.enc.json' },
  { src: 'taxonomy-index.json', out: 'vault-taxonomy-index.enc.json' },
  { src: 'checklist-chordata.json', out: 'vault-chordata.enc.json' },
  { src: 'checklist-insects.json', out: 'vault-insects.enc.json' },
  { src: 'insect-hosts-plant.json', out: 'vault-hosts-plant.enc.json' },
  { src: 'insect-hosts-other.json', out: 'vault-hosts-other.enc.json' },
  { src: 'insect-references.json', out: 'vault-references.enc.json' },
  { src: 'dragonflies-guide.json', out: 'vault-dragonflies.enc.json' },
  { src: 'hkbih-species.json', out: 'vault-hkbih-species.enc.json' },
  { src: 'hkbih-profiles.json', out: 'vault-hkbih-profiles.enc.json' },
  { src: 'literature-index.json', out: 'vault-literature-index.enc.json' },
  { src: 'literature-full.json', out: 'vault-literature-full.enc.json' },
  { src: 'ebird-hk.json', out: 'vault-ebird.enc.json' },
  { src: 'vietnam-odonata.json', out: 'vault-vn-odonata.enc.json' },
  { src: 'sssi-sites.json', out: 'vault-sssi.enc.json' },
  { src: 'sssi-maps.json', out: 'vault-sssi-maps.enc.json' },
  { src: 'dragonfly-books-index.json', out: 'vault-dragonfly-books-index.enc.json' },
  { src: 'dragonfly-books-full.json', out: 'vault-dragonfly-books-full.enc.json' },
  { src: 'jidf-index.json', out: 'vault-jidf-index.enc.json' },
  { src: 'jidf-full.json', out: 'vault-jidf-full.enc.json' },
  { src: 'jidf-tables.json', out: 'vault-jidf-tables.enc.json' },
  { src: 'spiders-index.json', out: 'vault-spiders-index.enc.json' },
  { src: 'spiders-plates.json', out: 'vault-spiders-plates.enc.json' },
  { src: 'cn-spiders-index.json', out: 'vault-cn-spiders-index.enc.json' },
  { src: 'cn-spiders-plates.json', out: 'vault-cn-spiders-plates.enc.json' },
  { src: 'cn-dragonflies-index.json', out: 'vault-cn-dragonflies-index.enc.json' },
  { src: 'cn-dragonflies-plates.json', out: 'vault-cn-dragonflies-plates.enc.json' },
  { src: 'cn-birds-index.json', out: 'vault-cn-birds-index.enc.json' },
  { src: 'cn-birds-plates.json', out: 'vault-cn-birds-plates.enc.json' },
  { src: 'cn-butterflies-index.json', out: 'vault-cn-butterflies-index.enc.json' },
  { src: 'cn-butterflies-plates.json', out: 'vault-cn-butterflies-plates.enc.json' },
  { src: 'collins-birds.json', out: 'vault-collins-birds.enc.json' },
  { src: 'tw-butterflies.json', out: 'vault-tw-butterflies.enc.json' },
  { src: 'world-bird-monographs.json', out: 'vault-world-bird-monographs.enc.json' },
  { src: 'hk-butterfly-notes.json', out: 'vault-hk-butterfly-notes.enc.json' },
  { src: 'cn-odonata-classics.json', out: 'vault-cn-odonata-classics.enc.json' },
  { src: 'cn-butterfly-monographs.json', out: 'vault-cn-butterfly-monographs.enc.json' },
  { src: 'hku-odonata-larvae-index.json', out: 'vault-hku-odonata-larvae-index.enc.json' },
  { src: 'hku-odonata-larvae-plates.json', out: 'vault-hku-odonata-larvae-plates.enc.json' },
  { src: 'hku-odonata-larvae-anisoptera-photos.json', out: 'vault-hku-odonata-larvae-anisoptera-photos.enc.json' },
  { src: 'hku-odonata-larvae-zygoptera-photos.json', out: 'vault-hku-odonata-larvae-zygoptera-photos.enc.json' },
  { src: 'hku-reptiles-index.json', out: 'vault-hku-reptiles-index.enc.json' },
  { src: 'hku-reptiles-snakes-photos.json', out: 'vault-hku-reptiles-snakes-photos.enc.json' },
  { src: 'hku-reptiles-lizards-photos.json', out: 'vault-hku-reptiles-lizards-photos.enc.json' },
  { src: 'hku-reptiles-turtles-photos.json', out: 'vault-hku-reptiles-turtles-photos.enc.json' },
];

const PLAINTEXT_TO_REMOVE = [
  'taxonomy-index.json',
  'checklist-chordata.json',
  'checklist-insects.json',
  'insect-hosts-plant.json',
  'insect-hosts-other.json',
  'insect-references.json',
  'dragonflies-guide.json',
];

function toBase64(bytes) {
  return Buffer.from(bytes).toString('base64');
}

async function resolvePassphrase(argv) {
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--passphrase-file' && argv[i + 1]) {
      const p = path.resolve(argv[++i]);
      return (await fs.readFile(p, 'utf8')).trim();
    }
  }
  const envKey = (process.env.BIOATLAS_VAULT_KEY || '').trim();
  if (envKey) return envKey;
  throw new Error(
    'Missing BIOATLAS_VAULT_KEY environment variable (or --passphrase-file <path>). Passphrase is never hardcoded.'
  );
}

async function deriveKey(passphrase, saltBytes) {
  const enc = new TextEncoder();
  const keyMaterial = await webcrypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return webcrypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function encryptPayload(plaintextStr, key, saltB64) {
  const iv = webcrypto.getRandomValues(new Uint8Array(12));
  const data = new TextEncoder().encode(plaintextStr);
  const cipherBuf = await webcrypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    data
  );
  return {
    v: 1,
    alg: 'AES-256-GCM',
    kdf: 'PBKDF2-SHA256',
    iter: PBKDF2_ITERATIONS,
    salt: saltB64,
    iv: toBase64(iv),
    ct: toBase64(new Uint8Array(cipherBuf)),
  };
}

async function resolveVaultSalt(rotateSalt) {
  if (!rotateSalt) {
    try {
      const existingRaw = await fs.readFile(
        path.join(OUT_DIR, 'vault-curated.enc.json'),
        'utf8'
      );
      const existing = JSON.parse(existingRaw);
      if (typeof existing.salt === 'string' && existing.salt.length >= 16) {
        const bytes = Buffer.from(existing.salt, 'base64');
        if (bytes.length === 16) {
          console.log(
            'Reusing existing vault salt (preserves unlocked browser sessions across app updates; pass --rotate-salt to force re-unlock).'
          );
          return { saltBytes: new Uint8Array(bytes), saltB64: existing.salt };
        }
      }
    } catch {
      // No existing vault yet; generate a fresh random salt below
    }
  } else {
    console.log('Rotating vault salt (--rotate-salt): all devices will require re-unlock.');
  }
  const saltBytes = webcrypto.getRandomValues(new Uint8Array(16));
  return { saltBytes, saltB64: toBase64(saltBytes) };
}

async function main() {
  const rotateSalt = process.argv.includes('--rotate-salt');
  let onlyFilter = '';
  const onlyIdx = process.argv.indexOf('--only');
  if (onlyIdx >= 0 && process.argv[onlyIdx + 1]) {
    onlyFilter = process.argv[onlyIdx + 1].trim().toLowerCase();
  }
  const targetVaults = onlyFilter
    ? VAULT_FILES.filter(
        (item) =>
          item.out.toLowerCase().includes(onlyFilter) ||
          item.src.toLowerCase().includes(onlyFilter)
      )
    : VAULT_FILES;

  if (targetVaults.length === 0) {
    throw new Error(`No vault entries matched --only "${onlyFilter}".`);
  }

  const passphrase = await resolvePassphrase(process.argv);
  await fs.mkdir(OUT_DIR, { recursive: true });

  // Reuse existing 16-byte salt by default so clients unlocked with the same passphrase
  // stay unlocked seamlessly across app updates, while every vault file still gets a
  // fresh random 96-bit AES-GCM IV on every build.
  const { saltBytes, saltB64 } = await resolveVaultSalt(rotateSalt);
  const key = await deriveKey(passphrase, saltBytes);

  console.log(
    onlyFilter
      ? `Encrypting selected biological vault shard(s) matching "${onlyFilter}" (AES-256-GCM / PBKDF2-SHA256)...`
      : 'Encrypting biological vault shards (AES-256-GCM / PBKDF2-SHA256)...'
  );
  for (const item of targetVaults) {
    const srcPath = path.join(SOURCE_DIR, item.src);
    const raw = await fs.readFile(srcPath, 'utf8');
    // Validate JSON before encrypting
    JSON.parse(raw);
    const envelope = await encryptPayload(raw, key, saltB64);
    const outPath = path.join(OUT_DIR, item.out);
    await fs.writeFile(outPath, JSON.stringify(envelope), 'utf8');
    const stat = await fs.stat(outPath);
    console.log(
      `   [OK] ${item.out} (${(stat.size / 1024).toFixed(1)} KB encrypted)`
    );
  }

  if (!onlyFilter) {
    // Remove plaintext JSON files from public/data/
    for (const plain of PLAINTEXT_TO_REMOVE) {
      const p = path.join(OUT_DIR, plain);
      try {
        await fs.unlink(p);
        console.log(`   [CLEANED] Removed plaintext public/data/${plain}`);
      } catch {
        // already absent
      }
    }
  }

  console.log(
    `\nDONE! Encrypted ${targetVaults.length} biological vault shard(s) cleanly.`
  );
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
