import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  bytesToBase64,
  decryptVaultEnvelope,
  deriveVaultKeyFromPassphrase,
  encryptVaultEnvelope,
} from '../vaultCrypto';
import {
  createCustomSpotPayload,
  loadCustomSpots,
  saveCustomSpots,
} from '../customSpotsStorage';
import {
  loadFieldNotes,
  saveFieldNotes,
  serializeNotesToMarkdown,
} from '../notesStorage';
import {
  addSpeciesTag,
  getAllTagStats,
  loadSpeciesTagsMap,
  removeSpeciesTag,
  saveSpeciesTagsMap,
  SUGGESTED_SPECIES_TAGS,
  toggleSpeciesTag,
} from '../speciesTagsStorage';
import {
  getPhotoChecklistTemplate,
  getSpeciesPhotoSummary,
  loadPhotoProgressMap,
  mergePersonalSpeciesBackup,
  parseImportedPersonalSpeciesDataJson,
  savePhotoProgressMap,
  serializePersonalSpeciesDataToJson,
  togglePhotoTrait,
} from '../speciesPhotoProgressStorage';
import type { EncryptedVaultEnvelope, FieldNote } from '../../types/biodiversity';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../../..');
const PUBLIC_DATA = path.join(PROJECT_ROOT, 'public', 'data');

describe('AES-256-GCM Vault Cryptography & Static Ciphertext Hygiene', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('encrypts and decrypts payloads via PBKDF2-SHA256 + AES-256-GCM and rejects wrong passphrases', async () => {
    const salt = bytesToBase64(globalThis.crypto.getRandomValues(new Uint8Array(16)));
    const keyRight = await deriveVaultKeyFromPassphrase('unit-test-key-alpha', salt, 10000);
    const keyWrong = await deriveVaultKeyFromPassphrase('unit-test-key-wrong', salt, 10000);

    const secret = { count: 42, label: '測試加密生物資料' };
    const envelope = await encryptVaultEnvelope(secret, keyRight, salt, 10000);

    expect(envelope.alg).toBe('AES-256-GCM');
    expect(envelope.kdf).toBe('PBKDF2-SHA256');
    expect(JSON.stringify(envelope)).not.toContain('測試加密生物資料');

    const decrypted = await decryptVaultEnvelope<typeof secret>(envelope, keyRight);
    expect(decrypted).toEqual(secret);

    await expect(decryptVaultEnvelope(envelope, keyWrong)).rejects.toThrow();
  });

  it('keeps a persisted derived key working across app updates when the salt is reused with a fresh random IV', async () => {
    const sharedSalt = bytesToBase64(globalThis.crypto.getRandomValues(new Uint8Array(16)));
    const keyV1 = await deriveVaultKeyFromPassphrase('persist-passphrase', sharedSalt, 5000);

    // Simulate exporting and persisting the derived raw key in localStorage on v1
    const exportedRaw = await globalThis.crypto.subtle.exportKey('raw', keyV1);
    const savedKeyB64 = bytesToBase64(new Uint8Array(exportedRaw));

    // Simulate a future app update re-encrypting new data with the SAME salt but a fresh IV
    const keyV2 = await deriveVaultKeyFromPassphrase('persist-passphrase', sharedSalt, 5000);
    const envV1 = await encryptVaultEnvelope({ ver: '2.5.0' }, keyV1, sharedSalt, 5000);
    const envV2 = await encryptVaultEnvelope({ ver: '2.5.1', extra: 11 }, keyV2, sharedSalt, 5000);

    expect(envV2.salt).toBe(envV1.salt);
    expect(envV2.iv).not.toBe(envV1.iv);

    // Re-import only the previously cached raw key from localStorage (no re-entering passphrase)
    const rawBytes = Uint8Array.from(atob(savedKeyB64), (c) => c.charCodeAt(0));
    const restoredKey = await globalThis.crypto.subtle.importKey(
      'raw',
      rawBytes,
      { name: 'AES-GCM', length: 256 },
      true,
      ['decrypt']
    );

    const decryptedV2 = await decryptVaultEnvelope<{ ver: string; extra: number }>(
      envV2,
      restoredKey
    );
    expect(decryptedV2).toEqual({ ver: '2.5.1', extra: 11 });
  });

  it('verifies all 45 public/data/vault-*.enc.json files are valid encrypted envelopes sharing one salt with zero plaintext shards', () => {
    const expectedVaults = [
      'vault-curated.enc.json',
      'vault-taxonomy-index.enc.json',
      'vault-chordata.enc.json',
      'vault-insects.enc.json',
      'vault-hosts-plant.enc.json',
      'vault-hosts-other.enc.json',
      'vault-references.enc.json',
      'vault-dragonflies.enc.json',
      'vault-hkbih-species.enc.json',
      'vault-hkbih-profiles.enc.json',
      'vault-literature-index.enc.json',
      'vault-literature-full.enc.json',
      'vault-ebird.enc.json',
      'vault-vn-odonata.enc.json',
      'vault-sssi.enc.json',
      'vault-sssi-maps.enc.json',
      'vault-dragonfly-books-index.enc.json',
      'vault-dragonfly-books-full.enc.json',
      'vault-jidf-index.enc.json',
      'vault-jidf-full.enc.json',
      'vault-jidf-tables.enc.json',
      'vault-spiders-index.enc.json',
      'vault-spiders-plates.enc.json',
      'vault-cn-spiders-index.enc.json',
      'vault-cn-spiders-plates.enc.json',
      'vault-cn-dragonflies-index.enc.json',
      'vault-cn-dragonflies-plates.enc.json',
      'vault-cn-birds-index.enc.json',
      'vault-cn-birds-plates.enc.json',
      'vault-cn-butterflies-index.enc.json',
      'vault-cn-butterflies-plates.enc.json',
      'vault-collins-birds.enc.json',
      'vault-tw-butterflies.enc.json',
      'vault-cn-odonata-classics.enc.json',
      'vault-cn-butterfly-monographs.enc.json',
      'vault-world-bird-monographs.enc.json',
      'vault-hk-butterfly-notes.enc.json',
      'vault-hku-odonata-larvae-index.enc.json',
      'vault-hku-odonata-larvae-plates.enc.json',
      'vault-hku-odonata-larvae-anisoptera-photos.enc.json',
      'vault-hku-odonata-larvae-zygoptera-photos.enc.json',
      'vault-hku-reptiles-index.enc.json',
      'vault-hku-reptiles-snakes-photos.enc.json',
      'vault-hku-reptiles-lizards-photos.enc.json',
      'vault-hku-reptiles-turtles-photos.enc.json',
    ];

    const filesInPublicData = fs.readdirSync(PUBLIC_DATA);
    const nonEncJson = filesInPublicData.filter(
      (f) => f.endsWith('.json') && !f.endsWith('.enc.json')
    );
    expect(nonEncJson).toEqual([]);

    const observedSalts = new Set<string>();
    for (const file of expectedVaults) {
      const fullPath = path.join(PUBLIC_DATA, file);
      expect(fs.existsSync(fullPath), `${file} must exist`).toBe(true);
      const raw = fs.readFileSync(fullPath, 'utf8');
      const env = JSON.parse(raw) as EncryptedVaultEnvelope;
      expect(env.v).toBe(1);
      expect(env.alg).toBe('AES-256-GCM');
      expect(env.kdf).toBe('PBKDF2-SHA256');
      expect(env.iter).toBeGreaterThanOrEqual(100000);
      expect(env.salt.length).toBeGreaterThan(10);
      expect(env.iv.length).toBeGreaterThan(10);
      expect(env.ct.length).toBeGreaterThan(20);
      observedSalts.add(env.salt);
      // Ensure zero unencrypted biological strings appear in ciphertext files
      expect(raw).not.toContain('Platalea');
      expect(raw).not.toContain('Troides');
      expect(raw).not.toContain('Paramesotriton');
      expect(raw).not.toContain('Acanthus ilicifolius');
      expect(raw).not.toContain('Mai Po Nature Reserve');
    }
    expect(observedSalts.size).toBe(1);
  });
});

describe('Custom Eco-Spots & Take Notes Local Storage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('creates, persists, and reloads custom eco-spots with custom bestMonths cleanly', () => {
    const spot = createCustomSpotPayload({
      zhName: '西貢企嶺下海濱',
      region: 'NT',
      districtZh: '西貢區',
      lat: 22.41512,
      lng: 114.27381,
      primaryHabitat: 'mangrove',
      bestMonths: [7, 4, 5, 6, 4],
      accessSummary: '乘 99 號巴士落車步行 8 分鐘',
      ecologicalHighlights: '潮退泥灘視野開闊',
    });
    saveCustomSpots([spot]);
    const loaded = loadCustomSpots();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].zhName).toBe('西貢企嶺下海濱');
    expect(loaded[0].isCustom).toBe(true);
    expect(loaded[0].coordinates).toEqual([22.41512, 114.27381]);
    expect(loaded[0].bestMonths).toEqual([4, 5, 6, 7]);
  });

  it('persists personal species Tags and Order-specific Photo Progress with combined JSON backup & merge', () => {
    expect(SUGGESTED_SPECIES_TAGS).toEqual(['見過', '認得', '已記錄']);

    let tags = loadSpeciesTagsMap();
    tags = toggleSpeciesTag(tags, 'Odonata examplei', '見過');
    tags = addSpeciesTag(tags, 'Odonata examplei', '#沙羅洞首拍');
    tags = addSpeciesTag(tags, 'Papiliona alpha', '認得');
    saveSpeciesTagsMap(tags);

    const reloadedTags = loadSpeciesTagsMap();
    expect(reloadedTags['odonata examplei']).toEqual(['見過', '沙羅洞首拍']);
    expect(getAllTagStats(reloadedTags)).toHaveLength(3);

    const afterRemove = removeSpeciesTag(reloadedTags, 'Odonata examplei', '沙羅洞首拍');
    expect(afterRemove['odonata examplei']).toEqual(['見過']);

    // Distinct templates by taxonomic Order / Class / Kingdom / HKBIH group
    const odoTpl = getPhotoChecklistTemplate({ order: 'Odonata', className: 'Insecta' });
    const lepiTpl = getPhotoChecklistTemplate({ order: 'Lepidoptera', className: 'Insecta' });
    const birdTpl = getPhotoChecklistTemplate({ className: 'Aves' });
    const amphTpl = getPhotoChecklistTemplate({ className: 'Amphibia' });
    const spiderTpl = getPhotoChecklistTemplate({ hkbihGroupId: 17 });
    const coralTpl = getPhotoChecklistTemplate({ hkbihGroupId: 3 });
    const intertidalTpl = getPhotoChecklistTemplate({ hkbihGroupId: 6 });
    const plantTpl = getPhotoChecklistTemplate({ kingdom: 'Plantae' });
    const algaeTpl = getPhotoChecklistTemplate({ kingdom: 'Algae' });
    const fungiTpl = getPhotoChecklistTemplate({ kingdom: 'Fungi' });
    expect(odoTpl.traits).toContain('雄蟲 (♂)');
    expect(odoTpl.traits).toContain('連結／交配');
    expect(lepiTpl.traits).toContain('翅面（展翅）');
    expect(lepiTpl.traits).toContain('幼蟲');
    expect(birdTpl.traits).toContain('繁殖羽／雄鳥');
    expect(amphTpl.traits).toContain('蝌蚪／幼體');
    expect(spiderTpl.traits).toContain('眼列特寫');
    expect(coralTpl.traits).toContain('珊瑚蟲／骨骼特寫');
    expect(intertidalTpl.traits).toContain('腹面／殼口或附肢');
    expect(plantTpl.traits).toContain('花朵／花序');
    expect(algaeTpl.traits).toContain('固著器／分枝特寫');
    expect(fungiTpl.traits).toContain('菌褶／菌孔（底面）');

    let photos = loadPhotoProgressMap();
    photos = togglePhotoTrait(photos, 'Odonata examplei', '雄蟲 (♂)');
    photos = togglePhotoTrait(photos, 'Odonata examplei', '雌蟲 (♀)');
    savePhotoProgressMap(photos);

    const summary = getSpeciesPhotoSummary(loadPhotoProgressMap(), 'Odonata examplei', {
      order: 'Odonata',
      className: 'Insecta',
    });
    expect(summary.completed).toBe(2);
    expect(summary.total).toBe(6);
    expect(summary.isComplete).toBe(false);

    // Combined JSON backup round-trip & merge
    const json = serializePersonalSpeciesDataToJson(reloadedTags, loadPhotoProgressMap());
    const parsed = parseImportedPersonalSpeciesDataJson(json);
    const merged = mergePersonalSpeciesBackup(
      { 'odonata examplei': ['已記錄'] },
      { 'odonata examplei': ['產卵'] },
      parsed
    );
    expect(merged.speciesTags['odonata examplei']).toEqual(['已記錄', '見過', '沙羅洞首拍']);
    expect(merged.photoProgress['odonata examplei']).toEqual(['產卵', '雄蟲 (♂)', '雌蟲 (♀)']);
  });

  it('persists Take Notes and serializes clean Markdown export', () => {
    const sample: FieldNote[] = [
      {
        id: 'note-1',
        targetType: 'spot',
        targetId: 'tai-po-kau',
        targetLabel: '大埔滘自然護理區',
        title: '紅徑步徑路況',
        content: '雨後石級微滑，溪水充沛。',
        tags: ['雨後', '溪澗'],
        createdAt: '2026-12-26T08:00:00.000Z',
        updatedAt: '2026-12-26T08:05:00.000Z',
      },
    ];
    saveFieldNotes(sample);
    expect(loadFieldNotes()).toHaveLength(1);

    const md = serializeNotesToMarkdown(sample);
    expect(md).toContain('# 香港生態誌 — 個人隨手筆記');
    expect(md).toContain('## 紅徑步徑路況');
    expect(md).toContain('景點筆記（大埔滘自然護理區）');
    expect(md).toContain('#雨後 #溪澗');
  });
});
