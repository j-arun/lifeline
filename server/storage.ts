import fs from 'fs';
import path from 'path';
import type {
  AdCacheArtifact,
  AppSettings,
  DomainId,
  ManifestArtifact,
  MdCacheArtifact,
  ModelProfileId,
  PdDomainLedgerArtifact,
  ProfileSummary,
  TransitBundleMetadata,
} from '../src/shared/lifeline.ts';
import type { ParsedNatalBundle } from './natalParser.ts';

const DATA_ROOT = path.resolve(process.cwd(), 'data');
const PROFILES_ROOT = path.resolve(DATA_ROOT, 'profiles');
const SETTINGS_PATH = path.resolve(DATA_ROOT, 'settings.json');
const SAMPLE_NATAL_PATH = path.resolve(
  process.cwd(),
  'public/assets/aistudio/Paste_December_10__2026_-_12_33PM_5c5a9fac'
);

const DEFAULT_SETTINGS: AppSettings = {
  natalEndpointTemplate: 'http://localhost:3000/api/natal/v1/dump/{personId}',
  transitEndpointTemplate:
    'http://localhost:3000/api/transit/dump?personId={personId}&from={from}&to={to}',
  maxMonthsPerTransitChunk: 12,
  geminiModel: 'gemini-4-hydrogen',
  anthropicModel: 'claude-sonnet-4-5',
  anthropicBaseUrl: 'https://api.anthropic.com/v1/messages',
  anthropicHasApiKey: false,
  qaProvider: 'private',
  privateLlmBaseUrl: 'http://localhost:11434',
  privateLlmModel: '',
  privateLlmAuthHeaderName: 'Authorization',
  privateLlmHasAuthToken: false,
};

export interface StoredSettings extends AppSettings {
  anthropicApiKey?: string;
  privateLlmAuthToken?: string;
}

export function ensureDataDirectories(): void {
  fs.mkdirSync(PROFILES_ROOT, { recursive: true });
}

export function validatePersonId(personId: string): string {
  const clean = personId.trim();
  if (!/^[A-Za-z0-9_-]{2,64}$/.test(clean)) {
    throw new Error(
      'Invalid person_id. Use 2–64 alphanumeric, hyphen, or underscore characters.'
    );
  }
  return clean;
}

export function validateSafeKey(key: string, label = 'key'): string {
  const clean = key.trim();
  if (!/^[A-Za-z0-9_-]{2,80}$/.test(clean)) {
    throw new Error(`Invalid ${label}: "${key}".`);
  }
  return clean;
}

function resolveProfileDir(personId: string): string {
  const clean = validatePersonId(personId);
  const resolved = path.resolve(PROFILES_ROOT, clean);
  if (!resolved.startsWith(PROFILES_ROOT + path.sep)) {
    throw new Error('Invalid profile directory path.');
  }
  return resolved;
}

function resolveSafeFile(baseDir: string, relativePath: string): string {
  const resolved = path.resolve(baseDir, relativePath);
  if (!resolved.startsWith(baseDir + path.sep)) {
    throw new Error('Invalid artifact file path.');
  }
  return resolved;
}

export function readStoredSettingsRaw(): StoredSettings {
  ensureDataDirectories();
  if (!fs.existsSync(SETTINGS_PATH)) {
    fs.writeFileSync(SETTINGS_PATH, JSON.stringify(DEFAULT_SETTINGS, null, 2), 'utf8');
    return {
      ...DEFAULT_SETTINGS,
      anthropicHasApiKey: Boolean(process.env.ANTHROPIC_API_KEY),
    };
  }
  try {
    const raw = JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf8')) as Partial<StoredSettings>;
    const qaProvider =
      raw.qaProvider === 'gemini' || raw.qaProvider === 'anthropic' ? raw.qaProvider : 'private';
    return {
      natalEndpointTemplate: raw.natalEndpointTemplate || DEFAULT_SETTINGS.natalEndpointTemplate,
      transitEndpointTemplate:
        raw.transitEndpointTemplate || DEFAULT_SETTINGS.transitEndpointTemplate,
      maxMonthsPerTransitChunk: Math.min(
        12,
        Math.max(1, Number(raw.maxMonthsPerTransitChunk) || 12)
      ),
      geminiModel: raw.geminiModel || DEFAULT_SETTINGS.geminiModel,
      anthropicModel: raw.anthropicModel || DEFAULT_SETTINGS.anthropicModel,
      anthropicBaseUrl: raw.anthropicBaseUrl || DEFAULT_SETTINGS.anthropicBaseUrl,
      anthropicHasApiKey: Boolean(raw.anthropicApiKey || process.env.ANTHROPIC_API_KEY),
      qaProvider,
      privateLlmBaseUrl: raw.privateLlmBaseUrl || DEFAULT_SETTINGS.privateLlmBaseUrl,
      privateLlmModel: raw.privateLlmModel || '',
      privateLlmAuthHeaderName: raw.privateLlmAuthHeaderName || 'Authorization',
      privateLlmHasAuthToken: Boolean(raw.privateLlmAuthToken),
      anthropicApiKey: raw.anthropicApiKey,
      privateLlmAuthToken: raw.privateLlmAuthToken,
    };
  } catch {
    return {
      ...DEFAULT_SETTINGS,
      anthropicHasApiKey: Boolean(process.env.ANTHROPIC_API_KEY),
    };
  }
}

export function readSettings(): AppSettings {
  const full = readStoredSettingsRaw();
  // Strip private secrets before sending to client
  const { anthropicApiKey: _a, privateLlmAuthToken: _p, ...publicSettings } = full;
  return publicSettings;
}

export function saveSettings(
  update: Partial<AppSettings> & {
    anthropicApiKey?: string;
    clearAnthropicKey?: boolean;
    privateLlmAuthToken?: string;
    clearPrivateToken?: boolean;
  }
): AppSettings {
  ensureDataDirectories();
  const existing = readStoredSettingsRaw();

  let nextPrivateToken = existing.privateLlmAuthToken || '';
  if (update.clearPrivateToken) {
    nextPrivateToken = '';
  } else if (typeof update.privateLlmAuthToken === 'string' && update.privateLlmAuthToken.trim()) {
    nextPrivateToken = update.privateLlmAuthToken.trim();
  }

  let nextAnthropicKey = existing.anthropicApiKey || '';
  if (update.clearAnthropicKey) {
    nextAnthropicKey = '';
  } else if (typeof update.anthropicApiKey === 'string' && update.anthropicApiKey.trim()) {
    nextAnthropicKey = update.anthropicApiKey.trim();
  }

  const qaProvider =
    update.qaProvider === 'anthropic' ||
    update.qaProvider === 'private' ||
    update.qaProvider === 'gemini'
      ? update.qaProvider
      : existing.qaProvider;

  const next: StoredSettings = {
    natalEndpointTemplate:
      update.natalEndpointTemplate?.trim() ||
      existing.natalEndpointTemplate ||
      DEFAULT_SETTINGS.natalEndpointTemplate,
    transitEndpointTemplate:
      update.transitEndpointTemplate?.trim() ||
      existing.transitEndpointTemplate ||
      DEFAULT_SETTINGS.transitEndpointTemplate,
    maxMonthsPerTransitChunk: Math.min(
      12,
      Math.max(1, Number(update.maxMonthsPerTransitChunk) || existing.maxMonthsPerTransitChunk || 12)
    ),
    geminiModel: update.geminiModel?.trim() || existing.geminiModel || DEFAULT_SETTINGS.geminiModel,
    anthropicModel:
      update.anthropicModel?.trim() || existing.anthropicModel || DEFAULT_SETTINGS.anthropicModel,
    anthropicBaseUrl:
      update.anthropicBaseUrl?.trim() ||
      existing.anthropicBaseUrl ||
      DEFAULT_SETTINGS.anthropicBaseUrl,
    anthropicHasApiKey: Boolean(nextAnthropicKey || process.env.ANTHROPIC_API_KEY),
    qaProvider,
    privateLlmBaseUrl:
      typeof update.privateLlmBaseUrl === 'string'
        ? update.privateLlmBaseUrl.trim()
        : existing.privateLlmBaseUrl || '',
    privateLlmModel:
      typeof update.privateLlmModel === 'string'
        ? update.privateLlmModel.trim()
        : existing.privateLlmModel || '',
    privateLlmAuthHeaderName:
      update.privateLlmAuthHeaderName?.trim() || existing.privateLlmAuthHeaderName || 'Authorization',
    privateLlmHasAuthToken: Boolean(nextPrivateToken),
    anthropicApiKey: nextAnthropicKey || undefined,
    privateLlmAuthToken: nextPrivateToken || undefined,
  };

  fs.writeFileSync(SETTINGS_PATH, JSON.stringify(next, null, 2), 'utf8');
  return readSettings();
}

export function readSampleNatalDump(): string {
  if (!fs.existsSync(SAMPLE_NATAL_PATH)) {
    throw new Error('Attached NV1-XMHEB8 sample dump file was not found in workspace assets.');
  }
  return fs.readFileSync(SAMPLE_NATAL_PATH, 'utf8');
}

export interface SavedProfileRecord {
  personId: string;
  onboardedAt: string;
  updatedAt: string;
  sourceMode: 'rest' | 'raw' | 'sample';
  restSourceEndpoint: string;
  birthLagnaLabel: string;
  birthRashiLabel: string;
  birthStarLabel: string;
  totalVargas: number;
}

function summarizeUnifiedCaches(profileDir: string) {
  const mdFiles = new Set<string>();
  const adFiles = new Set<string>();
  const ledgerFiles = new Set<string>();

  for (const modelProfile of ['gemini', 'anthropic'] as const) {
    const dir = resolveSafeFile(profileDir, `caches/${modelProfile}`);
    if (!fs.existsSync(dir)) continue;

    for (const f of fs.readdirSync(dir)) {
      if (f.startsWith('md_') && f.endsWith('.json')) mdFiles.add(f);
      else if (f.startsWith('ad_') && f.endsWith('.json')) adFiles.add(f);
    }

    const ledgersRoot = resolveSafeFile(dir, 'ledgers');
    if (fs.existsSync(ledgersRoot)) {
      const adDirs = fs.readdirSync(ledgersRoot, { withFileTypes: true });
      for (const adDir of adDirs) {
        if (!adDir.isDirectory()) continue;
        const dFiles = fs.readdirSync(resolveSafeFile(ledgersRoot, adDir.name));
        for (const df of dFiles) {
          if (df.endsWith('.json')) {
            ledgerFiles.add(`${adDir.name}/${df}`);
          }
        }
      }
    }
  }

  return {
    mdCount: mdFiles.size,
    adCount: adFiles.size,
    ledgerCount: ledgerFiles.size,
  };
}

function buildCachedSummary(profileDir: string): ProfileSummary['cachedSummary'] {
  const unified = summarizeUnifiedCaches(profileDir);
  return {
    gemini: unified,
    anthropic: unified,
  };
}

export function writeNatalDictionaryBundle(params: {
  personId: string;
  sourceMode: 'rest' | 'raw' | 'sample';
  restSourceEndpoint: string;
  rawDumpText: string;
  parsed: ParsedNatalBundle;
}): { profile: ProfileSummary; manifest: ManifestArtifact } {
  ensureDataDirectories();
  const cleanId = validatePersonId(params.personId);
  const profileDir = resolveProfileDir(cleanId);
  const layer1Dir = resolveSafeFile(profileDir, 'layer1');
  const geminiCacheDir = resolveSafeFile(profileDir, 'caches/gemini');
  const anthropicCacheDir = resolveSafeFile(profileDir, 'caches/anthropic');
  const transitsDir = resolveSafeFile(profileDir, 'transits');

  fs.mkdirSync(layer1Dir, { recursive: true });
  fs.mkdirSync(geminiCacheDir, { recursive: true });
  fs.mkdirSync(anthropicCacheDir, { recursive: true });
  fs.mkdirSync(transitsDir, { recursive: true });

  const now = new Date().toISOString();
  let onboardedAt = now;
  const profileJsonPath = resolveSafeFile(profileDir, 'profile.json');
  if (fs.existsSync(profileJsonPath)) {
    try {
      const prev = JSON.parse(fs.readFileSync(profileJsonPath, 'utf8')) as Partial<SavedProfileRecord>;
      if (prev.onboardedAt) onboardedAt = prev.onboardedAt;
    } catch {
      // ignore
    }
  }

  const rawPath = resolveSafeFile(profileDir, 'natal_footprint_raw.txt');
  fs.writeFileSync(rawPath, params.rawDumpText, 'utf8');

  const filesToWrite: Array<{
    fileName: string;
    layer: '1A' | '1B';
    description: string;
    content: string;
  }> = [
    {
      fileName: 'natal_footprint_raw.txt',
      layer: '1A',
      description: 'Raw plain-text NATAL_V1 dump archived verbatim',
      content: params.rawDumpText,
    },
    {
      fileName: 'layer1/natal_core.json',
      layer: '1B',
      description:
        'Birth Lagna, Rashi, Janma Star, calculation basis, lordships & D1 planetary placements',
      content: JSON.stringify(params.parsed.natalCore, null, 2),
    },
    {
      fileName: 'layer1/house_strength_and_stars.json',
      layer: '1B',
      description:
        'Houses L1–L12, Sripati Bhava Chalit cusps with computed Nakshatra Padas, SAV & 7-domain baseline',
      content: JSON.stringify(params.parsed.houseStrengthAndStars, null, 2),
    },
    {
      fileName: 'layer1/ashtakavarga_and_balas.json',
      layer: '1B',
      description:
        'Shadbala, Vimsopaka, SAV/BAV, Sodhya Pindas, Yogas/Doshas & Jaimini Karakas/Arudhas',
      content: JSON.stringify(params.parsed.ashtakavargaAndBalas, null, 2),
    },
    {
      fileName: 'layer1/dasha_master_tree.json',
      layer: '1B',
      description: 'Complete Vimshottari Mahadasha -> Antardasha -> Pratyantardasha timeline',
      content: JSON.stringify(params.parsed.dashaMasterTree, null, 2),
    },
    {
      fileName: 'layer1/vargas_d1_d144.json',
      layer: '1B',
      description:
        'Unified Divisional Chart Catalog (23 REST-parsed + deterministically computed D1–D49 & D144)',
      content: JSON.stringify(params.parsed.vargasCatalog, null, 2),
    },
  ];

  const artifactIndex: ManifestArtifact['artifacts'] = [];
  for (const item of filesToWrite) {
    const dest = resolveSafeFile(profileDir, item.fileName);
    if (item.fileName !== 'natal_footprint_raw.txt') {
      fs.writeFileSync(dest, item.content, 'utf8');
    }
    artifactIndex.push({
      fileName: item.fileName,
      layer: item.layer,
      description: item.description,
      bytes: Buffer.byteLength(item.content, 'utf8'),
    });
  }

  const manifest: ManifestArtifact = {
    personId: cleanId,
    restSourceEndpoint: params.restSourceEndpoint,
    sourceMode: params.sourceMode,
    generatedAt: now,
    schemaVersion: params.parsed.natalCore.schemaVersion,
    vargasSummary: {
      totalCharts: params.parsed.vargasCatalog.totalCharts,
      restParsedCount: params.parsed.vargasCatalog.restParsedCount,
      computedCount: params.parsed.vargasCatalog.computedCount,
    },
    artifacts: artifactIndex,
  };

  fs.writeFileSync(
    resolveSafeFile(profileDir, 'layer1/manifest.json'),
    JSON.stringify(manifest, null, 2),
    'utf8'
  );

  const birthLagnaLabel = `${params.parsed.natalCore.birthLagna.sign} ${params.parsed.natalCore.birthLagna.degree}`;
  const birthRashiLabel = params.parsed.natalCore.birthRashi.sign;
  const birthStarLabel = `${params.parsed.natalCore.birthStar.nakshatra} P${params.parsed.natalCore.birthStar.pada}`;

  const savedRecord: SavedProfileRecord = {
    personId: cleanId,
    onboardedAt,
    updatedAt: now,
    sourceMode: params.sourceMode,
    restSourceEndpoint: params.restSourceEndpoint,
    birthLagnaLabel,
    birthRashiLabel,
    birthStarLabel,
    totalVargas: params.parsed.vargasCatalog.totalCharts,
  };
  fs.writeFileSync(profileJsonPath, JSON.stringify(savedRecord, null, 2), 'utf8');

  return {
    profile: {
      personId: savedRecord.personId,
      onboardedAt: savedRecord.onboardedAt,
      updatedAt: savedRecord.updatedAt,
      sourceMode: savedRecord.sourceMode,
      birthLagnaLabel: savedRecord.birthLagnaLabel,
      birthRashiLabel: savedRecord.birthRashiLabel,
      birthStarLabel: savedRecord.birthStarLabel,
      totalVargas: savedRecord.totalVargas,
      cachedSummary: buildCachedSummary(profileDir),
    },
    manifest,
  };
}

export function listSavedProfiles(): ProfileSummary[] {
  ensureDataDirectories();
  const entries = fs.readdirSync(PROFILES_ROOT, { withFileTypes: true });
  const results: ProfileSummary[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    try {
      const profileDir = resolveProfileDir(entry.name);
      const pFile = resolveSafeFile(profileDir, 'profile.json');
      if (!fs.existsSync(pFile)) continue;
      const rec = JSON.parse(fs.readFileSync(pFile, 'utf8')) as SavedProfileRecord;
      results.push({
        personId: rec.personId,
        onboardedAt: rec.onboardedAt,
        updatedAt: rec.updatedAt,
        sourceMode: rec.sourceMode,
        birthLagnaLabel: rec.birthLagnaLabel,
        birthRashiLabel: rec.birthRashiLabel,
        birthStarLabel: rec.birthStarLabel,
        totalVargas: rec.totalVargas,
        cachedSummary: buildCachedSummary(profileDir),
      });
    } catch {
      // skip malformed folders
    }
  }

  return results.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function loadProfileBundle(personId: string) {
  const cleanId = validatePersonId(personId);
  const profileDir = resolveProfileDir(cleanId);
  const pFile = resolveSafeFile(profileDir, 'profile.json');
  if (!fs.existsSync(pFile)) {
    throw new Error(`Profile "${cleanId}" not found on server.`);
  }

  const readJson = <T,>(rel: string): T =>
    JSON.parse(fs.readFileSync(resolveSafeFile(profileDir, rel), 'utf8')) as T;

  const rec = readJson<SavedProfileRecord>('profile.json');
  const manifest = readJson<ManifestArtifact>('layer1/manifest.json');
  const natalCore = readJson<ParsedNatalBundle['natalCore']>('layer1/natal_core.json');
  const houseStrengthAndStars = readJson<ParsedNatalBundle['houseStrengthAndStars']>(
    'layer1/house_strength_and_stars.json'
  );
  const ashtakavargaAndBalas = readJson<ParsedNatalBundle['ashtakavargaAndBalas']>(
    'layer1/ashtakavarga_and_balas.json'
  );
  const dashaMasterTree = readJson<ParsedNatalBundle['dashaMasterTree']>(
    'layer1/dasha_master_tree.json'
  );
  const vargasCatalog = readJson<ParsedNatalBundle['vargasCatalog']>(
    'layer1/vargas_d1_d144.json'
  );

  return {
    profile: {
      personId: rec.personId,
      onboardedAt: rec.onboardedAt,
      updatedAt: rec.updatedAt,
      sourceMode: rec.sourceMode,
      birthLagnaLabel: rec.birthLagnaLabel,
      birthRashiLabel: rec.birthRashiLabel,
      birthStarLabel: rec.birthStarLabel,
      totalVargas: rec.totalVargas,
      cachedSummary: buildCachedSummary(profileDir),
    },
    manifest,
    natalCore,
    houseStrengthAndStars,
    ashtakavargaAndBalas,
    dashaMasterTree,
    vargasCatalog,
    folderPath: `data/profiles/${cleanId}/`,
  };
}

export function readProfileArtifactRaw(
  personId: string,
  fileName: string
): { contentType: string; content: string } {
  const cleanId = validatePersonId(personId);
  const profileDir = resolveProfileDir(cleanId);

  const allowedFiles = new Set([
    'natal_footprint_raw.txt',
    'profile.json',
    'layer1/manifest.json',
    'layer1/natal_core.json',
    'layer1/house_strength_and_stars.json',
    'layer1/ashtakavarga_and_balas.json',
    'layer1/dasha_master_tree.json',
    'layer1/vargas_d1_d144.json',
  ]);

  if (!allowedFiles.has(fileName)) {
    throw new Error('Requested artifact is not in the allowlisted Layer 1 dictionary.');
  }

  const target = resolveSafeFile(profileDir, fileName);
  if (!fs.existsSync(target)) {
    throw new Error('Artifact file does not exist.');
  }

  return {
    contentType: fileName.endsWith('.json') ? 'application/json' : 'text/plain; charset=utf-8',
    content: fs.readFileSync(target, 'utf8'),
  };
}

// ============================================================================
// TRANSIT BUNDLES (transits/<adKey>/)
// ============================================================================

export function makeAdKey(mdLord: string, adLord: string): string {
  return validateSafeKey(
    `${mdLord.toLowerCase().replace(/[^a-z0-9]/g, '')}_${adLord.toLowerCase().replace(/[^a-z0-9]/g, '')}`,
    'adKey'
  );
}

export function saveTransitBundle(params: {
  personId: string;
  adKey: string;
  metadata: TransitBundleMetadata;
  rawMerged: string;
  noMoonMacro: string;
}): TransitBundleMetadata {
  const cleanId = validatePersonId(params.personId);
  const safeAdKey = validateSafeKey(params.adKey, 'adKey');
  const profileDir = resolveProfileDir(cleanId);
  const bundleDir = resolveSafeFile(profileDir, `transits/${safeAdKey}`);
  fs.mkdirSync(bundleDir, { recursive: true });

  fs.writeFileSync(resolveSafeFile(bundleDir, 'raw_merged.txt'), params.rawMerged, 'utf8');
  fs.writeFileSync(resolveSafeFile(bundleDir, 'no_moon_macro.txt'), params.noMoonMacro, 'utf8');
  fs.writeFileSync(
    resolveSafeFile(bundleDir, 'meta.json'),
    JSON.stringify(params.metadata, null, 2),
    'utf8'
  );
  return params.metadata;
}

export function listTransitBundles(personId: string): TransitBundleMetadata[] {
  const cleanId = validatePersonId(personId);
  const profileDir = resolveProfileDir(cleanId);
  const transitsDir = resolveSafeFile(profileDir, 'transits');
  if (!fs.existsSync(transitsDir)) return [];

  const entries = fs.readdirSync(transitsDir, { withFileTypes: true });
  const results: TransitBundleMetadata[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    try {
      const metaPath = resolveSafeFile(transitsDir, `${entry.name}/meta.json`);
      if (fs.existsSync(metaPath)) {
        results.push(JSON.parse(fs.readFileSync(metaPath, 'utf8')) as TransitBundleMetadata);
      }
    } catch {
      // skip invalid
    }
  }
  return results.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function readTransitBundle(
  personId: string,
  adKey: string
): { metadata: TransitBundleMetadata; rawMerged: string; noMoonMacro: string } | null {
  const cleanId = validatePersonId(personId);
  const safeAdKey = validateSafeKey(adKey, 'adKey');
  const profileDir = resolveProfileDir(cleanId);
  const bundleDir = resolveSafeFile(profileDir, `transits/${safeAdKey}`);
  const metaPath = resolveSafeFile(bundleDir, 'meta.json');
  if (!fs.existsSync(metaPath)) return null;

  return {
    metadata: JSON.parse(fs.readFileSync(metaPath, 'utf8')) as TransitBundleMetadata,
    rawMerged: fs.readFileSync(resolveSafeFile(bundleDir, 'raw_merged.txt'), 'utf8'),
    noMoonMacro: fs.readFileSync(resolveSafeFile(bundleDir, 'no_moon_macro.txt'), 'utf8'),
  };
}

// ============================================================================
// DUAL-PROFILE CACHES (caches/gemini/ & caches/anthropic/)
// ============================================================================

function getCacheDir(personId: string, modelProfile: ModelProfileId): string {
  const cleanId = validatePersonId(personId);
  const profileDir = resolveProfileDir(cleanId);
  const dir = resolveSafeFile(profileDir, `caches/${modelProfile}`);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function saveMdCache(personId: string, artifact: MdCacheArtifact): MdCacheArtifact {
  const dir = getCacheDir(personId, artifact.modelProfile);
  const key = validateSafeKey(artifact.mdLord.toLowerCase(), 'mdLord');
  fs.writeFileSync(resolveSafeFile(dir, `md_${key}.json`), JSON.stringify(artifact, null, 2), 'utf8');
  return artifact;
}

export function readMdCache(
  personId: string,
  _modelProfile: ModelProfileId,
  mdLord: string
): MdCacheArtifact | null {
  const key = validateSafeKey(mdLord.toLowerCase(), 'mdLord');
  for (const prof of ['gemini', 'anthropic'] as const) {
    const dir = getCacheDir(personId, prof);
    const target = resolveSafeFile(dir, `md_${key}.json`);
    if (fs.existsSync(target)) {
      return JSON.parse(fs.readFileSync(target, 'utf8')) as MdCacheArtifact;
    }
  }
  return null;
}

export function saveAdCache(personId: string, artifact: AdCacheArtifact): AdCacheArtifact {
  const dir = getCacheDir(personId, artifact.modelProfile);
  const key = makeAdKey(artifact.mdLord, artifact.adLord);
  fs.writeFileSync(resolveSafeFile(dir, `ad_${key}.json`), JSON.stringify(artifact, null, 2), 'utf8');
  return artifact;
}

export function readAdCache(
  personId: string,
  _modelProfile: ModelProfileId,
  mdLord: string,
  adLord: string
): AdCacheArtifact | null {
  const key = makeAdKey(mdLord, adLord);
  for (const prof of ['gemini', 'anthropic'] as const) {
    const dir = getCacheDir(personId, prof);
    const target = resolveSafeFile(dir, `ad_${key}.json`);
    if (fs.existsSync(target)) {
      return JSON.parse(fs.readFileSync(target, 'utf8')) as AdCacheArtifact;
    }
  }
  return null;
}

export function savePdDomainLedger(
  personId: string,
  artifact: PdDomainLedgerArtifact
): PdDomainLedgerArtifact {
  const dir = getCacheDir(personId, artifact.modelProfile);
  const key = makeAdKey(artifact.mdLord, artifact.adLord);
  const adLedgerDir = resolveSafeFile(dir, `ledgers/${key}`);
  fs.mkdirSync(adLedgerDir, { recursive: true });

  const safeDomain = validateSafeKey(artifact.domainId, 'domainId');
  const fileName = `${safeDomain}.json`;
  const target = resolveSafeFile(adLedgerDir, fileName);

  const initialJson = JSON.stringify({ ...artifact, fileName }, null, 2);
  const bytes = Buffer.byteLength(initialJson, 'utf8');
  const finalArtifact: PdDomainLedgerArtifact = {
    ...artifact,
    fileName,
    bytes,
  };

  fs.writeFileSync(target, JSON.stringify(finalArtifact, null, 2), 'utf8');
  return finalArtifact;
}

export function readPdDomainLedger(
  personId: string,
  _modelProfile: ModelProfileId,
  mdLord: string,
  adLord: string,
  domainId: DomainId
): PdDomainLedgerArtifact | null {
  const key = makeAdKey(mdLord, adLord);
  const safeDomain = validateSafeKey(domainId, 'domainId');
  for (const prof of ['gemini', 'anthropic'] as const) {
    const dir = getCacheDir(personId, prof);
    const target = resolveSafeFile(dir, `ledgers/${key}/${safeDomain}.json`);
    if (fs.existsSync(target)) {
      return JSON.parse(fs.readFileSync(target, 'utf8')) as PdDomainLedgerArtifact;
    }
  }
  return null;
}

export function listPdDomainLedgersForAd(
  personId: string,
  _modelProfile: ModelProfileId,
  mdLord: string,
  adLord: string
): PdDomainLedgerArtifact[] {
  const key = makeAdKey(mdLord, adLord);
  const byFile = new Map<string, PdDomainLedgerArtifact>();

  for (const prof of ['gemini', 'anthropic'] as const) {
    const dir = getCacheDir(personId, prof);
    const adLedgerDir = resolveSafeFile(dir, `ledgers/${key}`);
    if (!fs.existsSync(adLedgerDir)) continue;

    const files = fs.readdirSync(adLedgerDir);
    for (const f of files) {
      if (!f.endsWith('.json') || byFile.has(f)) continue;
      try {
        byFile.set(
          f,
          JSON.parse(fs.readFileSync(resolveSafeFile(adLedgerDir, f), 'utf8')) as PdDomainLedgerArtifact
        );
      } catch {
        // skip invalid file
      }
    }
  }

  return Array.from(byFile.values());
}

export interface ProfileCachesSnapshot {
  transits: TransitBundleMetadata[];
  gemini: {
    mdCaches: MdCacheArtifact[];
    adCaches: AdCacheArtifact[];
    domainLedgers: PdDomainLedgerArtifact[];
  };
  anthropic: {
    mdCaches: MdCacheArtifact[];
    adCaches: AdCacheArtifact[];
    domainLedgers: PdDomainLedgerArtifact[];
  };
}

function readAllForModelProfile(personId: string, modelProfile: ModelProfileId) {
  const dir = getCacheDir(personId, modelProfile);
  const files = fs.readdirSync(dir);
  const mdCaches: MdCacheArtifact[] = [];
  const adCaches: AdCacheArtifact[] = [];
  const domainLedgers: PdDomainLedgerArtifact[] = [];

  for (const f of files) {
    if (!f.endsWith('.json')) continue;
    try {
      const content = JSON.parse(fs.readFileSync(resolveSafeFile(dir, f), 'utf8'));
      if (f.startsWith('md_')) mdCaches.push(content as MdCacheArtifact);
      else if (f.startsWith('ad_')) adCaches.push(content as AdCacheArtifact);
    } catch {
      // ignore corrupted cache
    }
  }

  const ledgersRoot = resolveSafeFile(dir, 'ledgers');
  if (fs.existsSync(ledgersRoot)) {
    const adDirs = fs.readdirSync(ledgersRoot, { withFileTypes: true });
    for (const adDir of adDirs) {
      if (!adDir.isDirectory()) continue;
      const adSubDir = resolveSafeFile(ledgersRoot, adDir.name);
      const dFiles = fs.readdirSync(adSubDir);
      for (const df of dFiles) {
        if (!df.endsWith('.json')) continue;
        try {
          domainLedgers.push(
            JSON.parse(fs.readFileSync(resolveSafeFile(adSubDir, df), 'utf8')) as PdDomainLedgerArtifact
          );
        } catch {
          // skip
        }
      }
    }
  }

  return { mdCaches, adCaches, domainLedgers };
}

export function listProfileCaches(personId: string): ProfileCachesSnapshot {
  const geminiRaw = readAllForModelProfile(personId, 'gemini');
  const anthropicRaw = readAllForModelProfile(personId, 'anthropic');

  const mdMap = new Map<string, MdCacheArtifact>();
  for (const m of [...geminiRaw.mdCaches, ...anthropicRaw.mdCaches]) {
    const key = m.mdLord.toLowerCase();
    if (!mdMap.has(key)) mdMap.set(key, m);
  }

  const adMap = new Map<string, AdCacheArtifact>();
  for (const a of [...geminiRaw.adCaches, ...anthropicRaw.adCaches]) {
    const key = makeAdKey(a.mdLord, a.adLord);
    if (!adMap.has(key)) adMap.set(key, a);
  }

  const ledgerMap = new Map<string, PdDomainLedgerArtifact>();
  for (const l of [...geminiRaw.domainLedgers, ...anthropicRaw.domainLedgers]) {
    const key = `${makeAdKey(l.mdLord, l.adLord)}:${l.domainId}`;
    if (!ledgerMap.has(key)) ledgerMap.set(key, l);
  }

  const unified = {
    mdCaches: Array.from(mdMap.values()),
    adCaches: Array.from(adMap.values()),
    domainLedgers: Array.from(ledgerMap.values()),
  };

  return {
    transits: listTransitBundles(personId),
    gemini: unified,
    anthropic: unified,
  };
}
