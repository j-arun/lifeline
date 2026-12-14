import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import type {
  AdCacheArtifact,
  AdNode,
  DomainId,
  EventTriggerEntry,
  MdCacheArtifact,
  ModelProfileId,
  PdDomainLedgerArtifact,
  PdNode,
  TransitBundleMetadata,
} from './src/shared/lifeline.ts';
import { LIFELINE_DOMAINS } from './src/shared/lifeline.ts';
import {
  discoverOllamaModels,
  extractJsonObject,
  runProfileLlmJson,
  runQaLlm,
} from './server/llmClient.ts';
import { parseNatalV1Dump } from './server/natalParser.ts';
import {
  buildAdGenerationPrompt,
  buildAllPromptBlueprints,
  buildConsolidatedPdDomainFallbackPrompt,
  buildConsolidatedPromptText,
  buildMdGenerationPrompt,
  buildPdLedgerPrompt,
  buildRuntimeQaPrompt,
  inferRelevantDomains,
  parseTargetMonthWindow,
  selectTriggersForQa,
  triggerMatchesMonthWindow,
} from './server/prompts.ts';
import {
  ensureDataDirectories,
  listProfileCaches,
  listSavedProfiles,
  loadProfileBundle,
  makeAdKey,
  readAdCache,
  readMdCache,
  readPdDomainLedger,
  readProfileArtifactRaw,
  readSampleNatalDump,
  readSettings,
  readStoredSettingsRaw,
  readTransitBundle,
  saveAdCache,
  saveMdCache,
  savePdDomainLedger,
  saveSettings,
  saveTransitBundle,
  validatePersonId,
  validateSafeKey,
  writeNatalDictionaryBundle,
} from './server/storage.ts';
import {
  extractPdTransitSlice,
  mergeTransitChunks,
  readSampleTransitDump,
  sliceDateRangeIntoChunks,
  stripMoonFromTransitDump,
} from './server/transitProcessor.ts';

const PORT = Number(process.env.APP_PORT || process.env.PORT || 3000);
const VALID_DOMAIN_IDS = new Set<DomainId>(LIFELINE_DOMAINS.map((d) => d.id));
const inFlightTransitEnsures = new Map<
  string,
  Promise<{
    metadata: TransitBundleMetadata;
    rawMerged: string;
    noMoonMacro: string;
    alreadyCached: boolean;
  }>
>();

function validateHttpUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid URL: "${rawUrl}"`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// endpoint URLs are allowed.');
  }
  return parsed;
}

function validateModelProfile(_val: unknown): ModelProfileId {
  // Single unified artifact cache profile: all MD, AD, and PD ledgers are created & stored under Gemini
  return 'gemini';
}

function validateAgeBracket(ageFromRaw: unknown, ageToRaw: unknown) {
  const from = Number(ageFromRaw);
  const to = Number(ageToRaw);
  if (!Number.isFinite(from) || !Number.isFinite(to) || from < 0 || to < from || to > 120) {
    throw new Error('Enter a valid approximate Age Bracket (e.g., 48 to 52) for cache generation.');
  }
  return { from, to };
}

function getExpectedOverlappingPds(matchedAd: AdNode, rawMerged: string): PdNode[] {
  const overlapPds = matchedAd.pds.filter((p) => {
    const slice = extractPdTransitSlice(rawMerged, p.startDate, p.endDate, true);
    return slice.overlappingMonths.length > 0;
  });
  return overlapPds.length > 0 ? overlapPds : matchedAd.pds;
}

async function startServer() {
  ensureDataDirectories();
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // Settings routes
  app.get('/api/settings', (_req, res) => {
    res.json(readSettings());
  });

  app.put('/api/settings', (req, res) => {
    try {
      const body = req.body || {};
      if (body.natalEndpointTemplate) {
        validateHttpUrl(String(body.natalEndpointTemplate).replace('{personId}', 'NV1-TEST'));
      }
      if (body.transitEndpointTemplate) {
        validateHttpUrl(
          String(body.transitEndpointTemplate)
            .replace('{personId}', 'NV1-TEST')
            .replace('{from}', 'June+2026')
            .replace('{to}', 'June+2027')
        );
      }
      if (body.anthropicBaseUrl && String(body.anthropicBaseUrl).trim()) {
        validateHttpUrl(String(body.anthropicBaseUrl).trim());
      }
      if (body.privateLlmBaseUrl && String(body.privateLlmBaseUrl).trim()) {
        validateHttpUrl(String(body.privateLlmBaseUrl).trim());
      }
      const saved = saveSettings(body);
      res.json(saved);
    } catch (err) {
      res
        .status(400)
        .json({ error: err instanceof Error ? err.message : 'Failed to save settings.' });
    }
  });

  // Discover running (/api/ps) and installed (/api/tags) models from Ollama / OpenAI-compatible Private LLM
  app.get('/api/ollama/models', async (req, res) => {
    try {
      const stored = readStoredSettingsRaw();
      const baseUrl =
        typeof req.query.baseUrl === 'string' && req.query.baseUrl.trim()
          ? req.query.baseUrl.trim()
          : stored.privateLlmBaseUrl || 'http://localhost:11434';
      const result = await discoverOllamaModels({
        baseUrl,
        authHeaderName: stored.privateLlmAuthHeaderName,
        authToken: stored.privateLlmAuthToken,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({
        reachable: false,
        runningModels: [],
        installedModels: [],
        allModels: [],
        error: err instanceof Error ? err.message : 'Failed to probe Ollama models.',
      });
    }
  });

  app.post('/api/ollama/models', async (req, res) => {
    try {
      const stored = readStoredSettingsRaw();
      const body = req.body || {};
      const baseUrl =
        typeof body.baseUrl === 'string' && body.baseUrl.trim()
          ? body.baseUrl.trim()
          : stored.privateLlmBaseUrl || 'http://localhost:11434';
      const authHeaderName =
        typeof body.authHeaderName === 'string' && body.authHeaderName.trim()
          ? body.authHeaderName.trim()
          : stored.privateLlmAuthHeaderName;
      const authToken =
        typeof body.authToken === 'string' && body.authToken.trim()
          ? body.authToken.trim()
          : stored.privateLlmAuthToken;

      const result = await discoverOllamaModels({
        baseUrl,
        authHeaderName,
        authToken,
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({
        reachable: false,
        runningModels: [],
        installedModels: [],
        allModels: [],
        error: err instanceof Error ? err.message : 'Failed to probe Ollama models.',
      });
    }
  });

  // List onboarded profiles
  app.get('/api/profiles', (_req, res) => {
    res.json({ profiles: listSavedProfiles() });
  });

  // Onboard person_id ONLY (NO age bracket here — age lives inside MD/AD Cache runs)
  app.post('/api/profiles/onboard', async (req, res) => {
    try {
      const body = req.body || {};
      const personId = validatePersonId(String(body.personId || ''));

      const sourceMode: 'rest' | 'raw' | 'sample' =
        body.sourceMode === 'raw' ? 'raw' : body.sourceMode === 'sample' ? 'sample' : 'rest';

      const settings = readSettings();
      let rawDumpText = '';
      let restSourceEndpoint = settings.natalEndpointTemplate.replace(
        '{personId}',
        encodeURIComponent(personId)
      );

      if (sourceMode === 'sample') {
        rawDumpText = readSampleNatalDump();
        restSourceEndpoint = 'workspace-sample://NV1-XMHEB8';
      } else if (sourceMode === 'raw') {
        rawDumpText = String(body.rawDumpText || '').trim();
        if (!rawDumpText) {
          res.status(400).json({ error: 'Paste the plain-text NATAL_V1 dump to ingest.' });
          return;
        }
        restSourceEndpoint = 'manual-raw-paste';
      } else {
        const targetUrl = validateHttpUrl(restSourceEndpoint);
        if (
          (targetUrl.hostname === 'localhost' || targetUrl.hostname === '127.0.0.1') &&
          String(targetUrl.port || '80') === String(PORT) &&
          targetUrl.pathname.startsWith('/api/natal/')
        ) {
          res.status(502).json({
            error: `The configured Natal endpoint (${targetUrl.toString()}) points to port ${PORT}, which is currently serving Lifeline itself. Update the Natal REST Endpoint in Settings to your external REST server, or use "Sample NV1-XMHEB8" / "Paste NATAL_V1".`,
          });
          return;
        }

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 15000);
        try {
          const upstream = await fetch(targetUrl.toString(), { signal: controller.signal });
          if (!upstream.ok) {
            throw new Error(`Natal REST endpoint returned HTTP ${upstream.status}`);
          }
          rawDumpText = await upstream.text();
        } finally {
          clearTimeout(timeout);
        }
      }

      if (!rawDumpText.includes('[NATAL PROFILE IDENTIFIER') && !rawDumpText.includes('[D1 RASHI CHART')) {
        res.status(422).json({
          error:
            'Input does not match NATAL_V1 dump format (missing [NATAL PROFILE IDENTIFIER] or [D1 RASHI CHART]).',
        });
        return;
      }

      const parsed = parseNatalV1Dump(rawDumpText, personId);
      writeNatalDictionaryBundle({
        personId,
        sourceMode,
        restSourceEndpoint,
        rawDumpText,
        parsed,
      });

      const bundle = loadProfileBundle(personId);
      res.json(bundle);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Onboarding failed.' });
    }
  });

  // Load full Layer 1 bundle for an onboarded person_id
  app.get('/api/profiles/:personId', (req, res) => {
    try {
      const bundle = loadProfileBundle(req.params.personId);
      res.json(bundle);
    } catch (err) {
      res.status(404).json({ error: err instanceof Error ? err.message : 'Profile not found.' });
    }
  });

  // Read individual dictionary artifact file
  app.get('/api/profiles/:personId/artifact', (req, res) => {
    try {
      const file = String(req.query.file || '');
      const result = readProfileArtifactRaw(req.params.personId, file);
      res.setHeader('Content-Type', result.contentType);
      res.send(result.content);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Artifact read error.' });
    }
  });

  // List all transit bundles and dual-profile caches (Gemini vs Anthropic)
  app.get('/api/profiles/:personId/caches', (req, res) => {
    try {
      const caches = listProfileCaches(req.params.personId);
      const overlappingPdMap: Record<string, number[]> = {};
      if (caches.transits.length > 0) {
        const bundle = loadProfileBundle(req.params.personId);
        for (const t of caches.transits) {
          const tb = readTransitBundle(req.params.personId, t.adKey);
          if (!tb) continue;
          const matchedMd = bundle.dashaMasterTree.mahadashas.find(
            (m) => m.mdLord.toLowerCase() === t.mdLord.toLowerCase()
          );
          const matchedAd = matchedMd?.ads.find(
            (a) => a.adLord.toLowerCase() === t.adLord.toLowerCase()
          );
          if (matchedAd) {
            overlappingPdMap[t.adKey] = getExpectedOverlappingPds(matchedAd, tb.rawMerged).map(
              (p) => p.index
            );
          }
        }
      }
      res.json({ ...caches, overlappingPdMap });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to list caches.' });
    }
  });

  // Preview all 4 prompts (MD, AD, PD Event-Trigger Ledger, Downstream Runtime QA)
  app.post('/api/profiles/:personId/prompts/preview', (req, res) => {
    try {
      const bundle = loadProfileBundle(req.params.personId);
      const body = req.body || {};
      const ageFrom = Number(body.ageFrom ?? 48);
      const ageTo = Number(body.ageTo ?? 52);

      const defaultMd = bundle.dashaMasterTree.mahadashas[3] || bundle.dashaMasterTree.mahadashas[0];
      const mdLord = String(body.mdLord || defaultMd?.mdLord || 'Venus');
      const matchedMd =
        bundle.dashaMasterTree.mahadashas.find((m) => m.mdLord.toLowerCase() === mdLord.toLowerCase()) ||
        defaultMd;
      const defaultAd = matchedMd?.ads[6] || matchedMd?.ads[0];
      const adLord = String(body.adLord || defaultAd?.adLord || 'Saturn');
      const matchedAd =
        matchedMd?.ads.find((a) => a.adLord.toLowerCase() === adLord.toLowerCase()) || defaultAd;
      const defaultPd = matchedAd?.pds[1] || matchedAd?.pds[0];
      const pdLord = String(body.pdLord || defaultPd?.pdLord || 'Mercury');

      const customAdPrompt =
        typeof body.customAdPrompt === 'string' ? body.customAdPrompt : undefined;

      const blueprints = buildAllPromptBlueprints({
        natalCore: bundle.natalCore,
        houseStrength: bundle.houseStrengthAndStars,
        balas: bundle.ashtakavargaAndBalas,
        dashaTree: bundle.dashaMasterTree,
        vargas: bundle.vargasCatalog,
        ageBracket: { from: ageFrom, to: ageTo },
        mdLord: matchedMd?.mdLord || mdLord,
        adLord: matchedAd?.adLord || adLord,
        pdLord,
        customAdPrompt,
      });

      res.json({
        personId: bundle.profile.personId,
        ageBracket: { from: ageFrom, to: ageTo },
        selectedWindow: {
          mdLord: matchedMd?.mdLord || mdLord,
          adLord: matchedAd?.adLord || adLord,
          pdLord,
        },
        blueprints,
      });
    } catch (err) {
      res
        .status(400)
        .json({ error: err instanceof Error ? err.message : 'Failed to build prompt previews.' });
    }
  });

  async function ensureTransitBundleInBackground(params: {
    bundle: ReturnType<typeof loadProfileBundle>;
    mdLord: string;
    adLord: string;
    sourceModeOverride?: 'rest' | 'raw' | 'sample';
    fromDateOverride?: string;
    toDateOverride?: string;
    rawTransitText?: string;
    forceRefresh?: boolean;
  }): Promise<{
    metadata: TransitBundleMetadata;
    rawMerged: string;
    noMoonMacro: string;
    alreadyCached: boolean;
  }> {
    const { bundle, mdLord, adLord } = params;
    const matchedMd = bundle.dashaMasterTree.mahadashas.find(
      (m) => m.mdLord.toLowerCase() === mdLord.toLowerCase()
    );
    const matchedAd = matchedMd?.ads.find(
      (a) => a.adLord.toLowerCase() === adLord.toLowerCase()
    );

    const resolvedMdLord = matchedMd?.mdLord || mdLord;
    const resolvedAdLord = matchedAd?.adLord || adLord;
    const adKey = makeAdKey(resolvedMdLord, resolvedAdLord);

    if (!params.forceRefresh && !params.rawTransitText) {
      const existing = readTransitBundle(bundle.profile.personId, adKey);
      if (existing) {
        return { ...existing, alreadyCached: true };
      }
    }

    const inflightKey = `${bundle.profile.personId}:${adKey}`;
    if (!params.forceRefresh && !params.rawTransitText && inFlightTransitEnsures.has(inflightKey)) {
      return inFlightTransitEnsures.get(inflightKey)!;
    }

    const work = (async () => {
      const fromDate = String(params.fromDateOverride || matchedAd?.startDate || '2026-06-01');
      const toDate = String(params.toDateOverride || matchedAd?.endDate || '2027-08-31');

      const sourceMode: 'rest' | 'raw' | 'sample' = params.rawTransitText
        ? 'raw'
        : params.sourceModeOverride
          ? params.sourceModeOverride
          : bundle.profile.sourceMode === 'sample'
            ? 'sample'
            : 'rest';

      let rawMerged = '';
      let chunkCount = 1;

      if (sourceMode === 'sample') {
        rawMerged = readSampleTransitDump();
      } else if (sourceMode === 'raw') {
        rawMerged = String(params.rawTransitText || '').trim();
        if (!rawMerged) {
          throw new Error('Paste plain-text Transit dump content to ingest.');
        }
      } else {
        const settings = readSettings();
        const chunks = sliceDateRangeIntoChunks(
          fromDate,
          toDate,
          settings.maxMonthsPerTransitChunk
        );
        chunkCount = chunks.length;

        const fetchedChunks: string[] = [];
        for (const chunk of chunks) {
          const urlStr = settings.transitEndpointTemplate
            .replace('{personId}', encodeURIComponent(bundle.profile.personId))
            .replace('{from}', encodeURIComponent(chunk.fromLabel))
            .replace('{to}', encodeURIComponent(chunk.toLabel));

          const targetUrl = validateHttpUrl(urlStr);
          if (
            (targetUrl.hostname === 'localhost' || targetUrl.hostname === '127.0.0.1') &&
            String(targetUrl.port || '80') === String(PORT) &&
            targetUrl.pathname.startsWith('/api/transit')
          ) {
            throw new Error(
              `Transit REST endpoint (${targetUrl.toString()}) points to port ${PORT}, which is running Lifeline itself. Point Settings to your external ephemeris REST host.`
            );
          }

          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), 30000);
          try {
            const upstream = await fetch(targetUrl.toString(), { signal: controller.signal });
            if (!upstream.ok) {
              throw new Error(
                `Transit REST chunk ${chunk.chunkIndex} (${chunk.fromLabel}..${chunk.toLabel}) returned HTTP ${upstream.status}`
              );
            }
            fetchedChunks.push(await upstream.text());
          } finally {
            clearTimeout(timeout);
          }
        }
        rawMerged = mergeTransitChunks(fetchedChunks);
      }

      if (!rawMerged.includes('[TRANSIT DUMP HEADER]') && !rawMerged.includes('=== MONTH')) {
        throw new Error(
          'Transit input does not match expected Gochara transit dump format (missing [TRANSIT DUMP HEADER] or === MONTH blocks).'
        );
      }

      const stripped = stripMoonFromTransitDump(rawMerged);
      const metadata: TransitBundleMetadata = {
        adKey,
        mdLord: resolvedMdLord,
        adLord: resolvedAdLord,
        fromDate,
        toDate,
        chunkCount,
        sourceMode,
        rawBytes: stripped.rawBytes,
        noMoonBytes: stripped.noMoonBytes,
        compressionRatioPercent: stripped.compressionRatioPercent,
        monthsFound: stripped.monthsFound,
        updatedAt: new Date().toISOString(),
      };

      saveTransitBundle({
        personId: bundle.profile.personId,
        adKey,
        metadata,
        rawMerged,
        noMoonMacro: stripped.cleanedText,
      });

      return {
        metadata,
        rawMerged,
        noMoonMacro: stripped.cleanedText,
        alreadyCached: false,
      };
    })();

    inFlightTransitEnsures.set(inflightKey, work);
    try {
      return await work;
    } finally {
      inFlightTransitEnsures.delete(inflightKey);
    }
  }

  // Silent Background Transit Ensure (called automatically when selecting AD or firing AD/PD)
  app.post('/api/profiles/:personId/transits/ensure', async (req, res) => {
    try {
      const bundle = loadProfileBundle(req.params.personId);
      const body = req.body || {};
      const mdLord = String(body.mdLord || 'Venus');
      const adLord = String(body.adLord || 'Saturn');
      const result = await ensureTransitBundleInBackground({
        bundle,
        mdLord,
        adLord,
        rawTransitText: typeof body.rawTransitText === 'string' ? body.rawTransitText : undefined,
        forceRefresh: Boolean(body.forceRefresh),
      });
      res.json({ metadata: result.metadata, alreadyCached: result.alreadyCached });
    } catch (err) {
      res
        .status(502)
        .json({ error: err instanceof Error ? err.message : 'Background transit fetch failed.' });
    }
  });

  // Ingest Transit Dump (Backwards-compatible route + optional manual raw override)
  app.post('/api/profiles/:personId/transits/ingest', async (req, res) => {
    try {
      const bundle = loadProfileBundle(req.params.personId);
      const body = req.body || {};
      const mdLord = String(body.mdLord || 'Venus');
      const adLord = String(body.adLord || 'Saturn');
      const sourceMode: 'rest' | 'raw' | 'sample' =
        body.sourceMode === 'raw' ? 'raw' : body.sourceMode === 'sample' ? 'sample' : 'rest';

      const result = await ensureTransitBundleInBackground({
        bundle,
        mdLord,
        adLord,
        sourceModeOverride: sourceMode,
        fromDateOverride: body.fromDate ? String(body.fromDate) : undefined,
        toDateOverride: body.toDate ? String(body.toDate) : undefined,
        rawTransitText: sourceMode === 'raw' ? String(body.rawTransitText || '') : undefined,
        forceRefresh: true,
      });

      res.json({ metadata: result.metadata });
    } catch (err) {
      res
        .status(400)
        .json({ error: err instanceof Error ? err.message : 'Transit ingestion failed.' });
    }
  });

  // Execute Layer 2: One-Time MD Cache Generation (Zero Moon Transits, Locked Per Profile + MD)
  app.post('/api/profiles/:personId/execute/md', async (req, res) => {
    try {
      const bundle = loadProfileBundle(req.params.personId);
      const body = req.body || {};
      const modelProfile = validateModelProfile(body.modelProfile);
      const ageBracket = validateAgeBracket(body.ageFrom, body.ageTo);
      const mdLord = String(body.mdLord || 'Venus');
      const customPrompt =
        typeof body.customPrompt === 'string' ? body.customPrompt.trim() : undefined;

      const matchedMd = bundle.dashaMasterTree.mahadashas.find(
        (m) => m.mdLord.toLowerCase() === mdLord.toLowerCase()
      );
      if (!matchedMd) {
        res.status(400).json({ error: `Mahadasha "${mdLord}" was not found in Dasha tree.` });
        return;
      }

      const existingMd = readMdCache(bundle.profile.personId, modelProfile, matchedMd.mdLord);
      if (existingMd) {
        res.status(409).json({
          error: `MD Cache for ${matchedMd.mdLord} has already been created on the ${
            modelProfile === 'anthropic' ? 'Anthropic Claude' : 'Gemini'
          } profile and cannot be recreated.`,
        });
        return;
      }

      const built = buildMdGenerationPrompt({
        natalCore: bundle.natalCore,
        houseStrength: bundle.houseStrengthAndStars,
        balas: bundle.ashtakavargaAndBalas,
        dashaTree: bundle.dashaMasterTree,
        vargas: bundle.vargasCatalog,
        mdLord: matchedMd.mdLord,
        ageBracket,
        customPrompt,
      });

      const { data, modelUsed } = await runProfileLlmJson<MdCacheArtifact>({
        modelProfile,
        systemInstruction: built.systemInstruction,
        userPrompt: built.userPrompt,
      });

      const artifact: MdCacheArtifact = {
        ...data,
        layer: 'LAYER_2_MD_CACHE',
        modelProfile,
        modelUsed,
        profileCode: bundle.profile.personId,
        mdLord: matchedMd.mdLord,
        mdSpan: `${matchedMd.startDate}..${matchedMd.endDate}`,
        ageBracket,
        generatedAt: new Date().toISOString(),
        transitIncluded: false,
      };

      saveMdCache(bundle.profile.personId, artifact);
      res.json({ artifact });
    } catch (err) {
      res
        .status(500)
        .json({ error: err instanceof Error ? err.message : 'MD Cache generation failed.' });
    }
  });

  // Execute Layer 3: One-Time AD Cache Generation (Always Excludes Moon Transits, Locked Per Profile + AD)
  app.post('/api/profiles/:personId/execute/ad', async (req, res) => {
    try {
      const bundle = loadProfileBundle(req.params.personId);
      const body = req.body || {};
      const modelProfile = validateModelProfile(body.modelProfile);
      const ageBracket = validateAgeBracket(body.ageFrom, body.ageTo);
      const mdLord = String(body.mdLord || 'Venus');
      const adLord = String(body.adLord || 'Saturn');
      const customPrompt =
        typeof body.customPrompt === 'string' ? body.customPrompt.trim() : undefined;

      const matchedMd = bundle.dashaMasterTree.mahadashas.find(
        (m) => m.mdLord.toLowerCase() === mdLord.toLowerCase()
      );
      const matchedAd = matchedMd?.ads.find(
        (a) => a.adLord.toLowerCase() === adLord.toLowerCase()
      );
      if (!matchedMd || !matchedAd) {
        res.status(400).json({ error: `AD "${mdLord} > ${adLord}" not found in Dasha tree.` });
        return;
      }

      const mdCache = readMdCache(bundle.profile.personId, modelProfile, matchedMd.mdLord);
      if (!mdCache) {
        res.status(400).json({
          error: `Create the one-time MD Cache for ${matchedMd.mdLord} first before firing its AD Cache.`,
        });
        return;
      }

      const existingAd = readAdCache(
        bundle.profile.personId,
        modelProfile,
        matchedMd.mdLord,
        matchedAd.adLord
      );
      if (existingAd) {
        res.status(409).json({
          error: `AD Cache for ${matchedMd.mdLord} > ${matchedAd.adLord} has already been created on the ${
            modelProfile === 'anthropic' ? 'Anthropic Claude' : 'Gemini'
          } profile and cannot be recreated.`,
        });
        return;
      }

      // Automatically ensure non-moon transits in the background without requiring Step 2
      const transitBundle = await ensureTransitBundleInBackground({
        bundle,
        mdLord: matchedMd.mdLord,
        adLord: matchedAd.adLord,
      });

      const built = buildAdGenerationPrompt({
        natalCore: bundle.natalCore,
        houseStrength: bundle.houseStrengthAndStars,
        balas: bundle.ashtakavargaAndBalas,
        dashaTree: bundle.dashaMasterTree,
        vargas: bundle.vargasCatalog,
        mdLord: matchedMd.mdLord,
        adLord: matchedAd.adLord,
        ageBracket,
        mdCache,
        noMoonMacroTransit: transitBundle.noMoonMacro,
        customPrompt,
      });

      const { data, modelUsed } = await runProfileLlmJson<AdCacheArtifact>({
        modelProfile,
        systemInstruction: built.systemInstruction,
        userPrompt: built.userPrompt,
      });

      const artifact: AdCacheArtifact = {
        ...data,
        layer: 'LAYER_3_AD_CACHE',
        modelProfile,
        modelUsed,
        profileCode: bundle.profile.personId,
        mdLord: matchedMd.mdLord,
        adLord: matchedAd.adLord,
        adSpan: `${matchedAd.startDate}..${matchedAd.endDate}`,
        ageBracket,
        generatedAt: new Date().toISOString(),
        transitIncluded: Boolean(transitBundle),
      };

      saveAdCache(bundle.profile.personId, artifact);
      res.json({ artifact });
    } catch (err) {
      res
        .status(500)
        .json({ error: err instanceof Error ? err.message : 'AD Cache generation failed.' });
    }
  });

  // Execute Layer 4/5: Per-Domain PD Event-Trigger Ledger across single PD or all overlapping PDs
  // Saves standalone JSON file per domain: caches/<profile>/ledgers/<adKey>/<domainId>.json
  app.post('/api/profiles/:personId/execute/pd-ledger', async (req, res) => {
    try {
      const bundle = loadProfileBundle(req.params.personId);
      const body = req.body || {};
      const modelProfile = validateModelProfile(body.modelProfile);
      const mdLord = String(body.mdLord || 'Venus');
      const adLord = String(body.adLord || 'Saturn');
      const domainId = String(body.domainId || 'career') as DomainId;
      const pdScope: 'single' | 'all' = body.pdScope === 'all' ? 'all' : 'single';
      const targetPdIndex = body.pdIndex ? Number(body.pdIndex) : null;

      const domainDef = LIFELINE_DOMAINS.find((d) => d.id === domainId);
      if (!domainDef) {
        res.status(400).json({ error: `Unknown domainId "${domainId}".` });
        return;
      }

      const matchedMd = bundle.dashaMasterTree.mahadashas.find(
        (m) => m.mdLord.toLowerCase() === mdLord.toLowerCase()
      );
      const matchedAd = matchedMd?.ads.find(
        (a) => a.adLord.toLowerCase() === adLord.toLowerCase()
      );
      if (!matchedMd || !matchedAd) {
        res.status(400).json({ error: `AD "${mdLord} > ${adLord}" not found in Dasha tree.` });
        return;
      }

      // Automatically ensure full-Moon + non-Moon transit bundle in background
      const transitBundle = await ensureTransitBundleInBackground({
        bundle,
        mdLord: matchedMd.mdLord,
        adLord: matchedAd.adLord,
      });

      const mdCache = readMdCache(bundle.profile.personId, modelProfile, matchedMd.mdLord);
      const adCache = readAdCache(
        bundle.profile.personId,
        modelProfile,
        matchedMd.mdLord,
        matchedAd.adLord
      );
      if (!mdCache || !adCache) {
        res.status(400).json({
          error: `Create both the one-time MD Cache (${matchedMd.mdLord}) and AD Cache (${matchedMd.mdLord} > ${matchedAd.adLord}) before PD Cache can generate Event Ledgers.`,
        });
        return;
      }

      const existingLedger = readPdDomainLedger(
        bundle.profile.personId,
        modelProfile,
        matchedMd.mdLord,
        matchedAd.adLord,
        domainDef.id
      );
      const existingPdIndices = new Set(
        (existingLedger?.pdsProcessed || []).map((p) => p.pdIndex)
      );

      const expectedPds = getExpectedOverlappingPds(matchedAd, transitBundle.rawMerged);
      let pdsToRun: PdNode[] = [];

      if (pdScope === 'single') {
        const targetPd = targetPdIndex
          ? matchedAd.pds.find((p) => p.index === targetPdIndex)
          : expectedPds[0] || matchedAd.pds[0];
        if (!targetPd) {
          res.status(400).json({ error: 'Selected PD slice was not found inside this AD.' });
          return;
        }
        if (existingPdIndices.has(targetPd.index)) {
          res.status(409).json({
            error: `PD #${targetPd.index} (${targetPd.pdLord}) inside "${domainDef.id}.json" has already been created on Gemini and is locked.`,
          });
          return;
        }
        pdsToRun = [targetPd];
      } else {
        const remainingPds = expectedPds.filter((p) => !existingPdIndices.has(p.index));
        if (remainingPds.length === 0) {
          res.status(409).json({
            error: `PD Event Ledger "${domainDef.id}.json" for ${matchedMd.mdLord} > ${matchedAd.adLord} has already completed all ${expectedPds.length} overlapping PDs on Gemini and is locked.`,
          });
          return;
        }
        pdsToRun = remainingPds;
      }

      const processedMap = new Map<
        number,
        {
          pdIndex: number;
          pdLord: string;
          pdSpan: string;
          triggerCount: number;
          pdCapabilitySummary: string;
        }
      >();
      let mergedTriggers: EventTriggerEntry[] = [];

      if (existingLedger) {
        for (const p of existingLedger.pdsProcessed) {
          processedMap.set(p.pdIndex, p);
        }
        mergedTriggers = [...existingLedger.triggers];
      }

      const adMacroNoMoonSummary = transitBundle.noMoonMacro.slice(0, 10000);
      let lastModelUsed = existingLedger?.modelUsed || '';

      for (let i = 0; i < pdsToRun.length; i += 2) {
        const chunk = pdsToRun.slice(i, i + 2);
        const batchResults = await Promise.all(
          chunk.map(async (pdNode) => {
            const pdSlice = extractPdTransitSlice(
              transitBundle.rawMerged,
              pdNode.startDate,
              pdNode.endDate,
              true
            );

            const built = buildPdLedgerPrompt({
              natalCore: bundle.natalCore,
              houseStrength: bundle.houseStrengthAndStars,
              balas: bundle.ashtakavargaAndBalas,
              vargas: bundle.vargasCatalog,
              mdLord: matchedMd.mdLord,
              adLord: matchedAd.adLord,
              pdNode,
              domain: domainDef,
              adCache,
              adMacroNoMoonSummary,
              pdTransitWithMoon: pdSlice.sliceText,
            });

            const { data, modelUsed } = await runProfileLlmJson<{
              pdCapabilitySummary?: string;
              triggers?: Array<Partial<EventTriggerEntry>>;
            }>({
              modelProfile,
              systemInstruction: built.systemInstruction,
              userPrompt: built.userPrompt,
            });

            return { pdNode, data, modelUsed };
          })
        );

        for (const { pdNode, data, modelUsed } of batchResults) {
          lastModelUsed = modelUsed;
          const normalizedTriggers: EventTriggerEntry[] = (data.triggers || []).map((t, idx) => {
            const rawPol = String(t.polarity || 'Mixed');
            const polarity: EventTriggerEntry['polarity'] =
              rawPol === 'Breakthrough' ||
              rawPol === 'Supportive' ||
              rawPol === 'Caution' ||
              rawPol === 'Friction'
                ? rawPol
                : 'Mixed';

            return {
              triggerId:
                t.triggerId ||
                `PD${pdNode.index}-${domainDef.id.slice(0, 3).toUpperCase()}-${String(idx + 1).padStart(3, '0')}`,
              pdIndex: pdNode.index,
              pdLord: pdNode.pdLord,
              domainId: domainDef.id,
              scenarioId: String(t.scenarioId || domainDef.scenarios[0]?.id || 'S1.1'),
              corridorId: String(
                t.corridorId ||
                  `${matchedMd.mdLord.slice(0, 3).toUpperCase()}-${matchedAd.adLord.slice(0, 3).toUpperCase()}-${domainDef.id.slice(0, 3).toUpperCase()}`
              ),
              dateWindow: String(t.dateWindow || `${pdNode.startDate}..${pdNode.endDate}`),
              primaryTrigger: String(t.primaryTrigger || 'PAR / Gate Hit'),
              lunarContext: String(t.lunarContext || 'Moon Included (Tara / Chandra Bala)'),
              polarity,
              eventDescription: String(t.eventDescription || ''),
            };
          });

          processedMap.set(pdNode.index, {
            pdIndex: pdNode.index,
            pdLord: pdNode.pdLord,
            pdSpan: `${pdNode.startDate}..${pdNode.endDate}`,
            triggerCount: normalizedTriggers.length,
            pdCapabilitySummary:
              data.pdCapabilitySummary ||
              `Full natal & transit capability for ${pdNode.pdLord} PD in ${domainDef.name}.`,
          });
          mergedTriggers = mergedTriggers
            .filter((t) => t.pdIndex !== pdNode.index)
            .concat(normalizedTriggers);
        }
      }

      const pdsProcessed = Array.from(processedMap.values()).sort(
        (a, b) => a.pdIndex - b.pdIndex
      );

      const savedLedger = savePdDomainLedger(bundle.profile.personId, {
        layer: 'LAYER_4_5_DOMAIN_LEDGER',
        modelProfile,
        modelUsed: lastModelUsed || modelProfile,
        profileCode: bundle.profile.personId,
        mdLord: matchedMd.mdLord,
        adLord: matchedAd.adLord,
        adSpan: `${matchedAd.startDate}..${matchedAd.endDate}`,
        domainId: domainDef.id,
        domainName: domainDef.name,
        fileName: `${domainDef.id}.json`,
        bytes: 0,
        generatedAt: new Date().toISOString(),
        pdsProcessed,
        totalTriggers: mergedTriggers.length,
        triggers: mergedTriggers,
      });

      res.json({ ledger: savedLedger });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Domain Event Ledger generation failed.',
      });
    }
  });

  // Manual Fallback Step 1: Generate a Consolidated Copy-Paste Prompt (MD, AD, or PD)
  app.post('/api/profiles/:personId/fallback/prompt', async (req, res) => {
    try {
      const bundle = loadProfileBundle(req.params.personId);
      const body = req.body || {};
      const modelProfile = validateModelProfile(body.modelProfile);
      const rawLayer = String(body.layer || 'MD').toUpperCase();
      const layer: 'MD' | 'AD' | 'PD' =
        rawLayer === 'AD' ? 'AD' : rawLayer === 'PD' ? 'PD' : 'MD';

      const mdLord = String(body.mdLord || 'Venus');
      const matchedMd = bundle.dashaMasterTree.mahadashas.find(
        (m) => m.mdLord.toLowerCase() === mdLord.toLowerCase()
      );
      if (!matchedMd) {
        res.status(400).json({ error: `Mahadasha "${mdLord}" not found in Dasha tree.` });
        return;
      }

      if (layer === 'MD') {
        const ageBracket = validateAgeBracket(body.ageFrom ?? 42, body.ageTo ?? 62);
        const existingMd = readMdCache(bundle.profile.personId, modelProfile, matchedMd.mdLord);
        if (existingMd) {
          res.status(409).json({
            error: `MD Cache for ${matchedMd.mdLord} has already been created on the ${
              modelProfile === 'anthropic' ? 'Anthropic Claude' : 'Gemini'
            } profile and is locked. Consolidated Prompt / Fallback is disabled.`,
            alreadyLocked: true,
          });
          return;
        }
        const built = buildMdGenerationPrompt({
          natalCore: bundle.natalCore,
          houseStrength: bundle.houseStrengthAndStars,
          balas: bundle.ashtakavargaAndBalas,
          dashaTree: bundle.dashaMasterTree,
          vargas: bundle.vargasCatalog,
          mdLord: matchedMd.mdLord,
          ageBracket,
          customPrompt: typeof body.customPrompt === 'string' ? body.customPrompt : undefined,
        });
        const consolidatedPrompt = buildConsolidatedPromptText(built);

        res.json({
          layer: 'MD',
          targetLabel: `${matchedMd.mdLord} MD (${matchedMd.startDate}..${matchedMd.endDate}) · Age ${ageBracket.from}–${ageBracket.to}`,
          consolidatedPrompt,
          charCount: consolidatedPrompt.length,
          estimatedTokens: Math.ceil(consolidatedPrompt.length / 4),
          alreadyLocked: false,
          transitInfo: {
            included: false,
            moonIncluded: false,
          },
        });
        return;
      }

      const adLord = String(body.adLord || matchedMd.ads[0]?.adLord || 'Saturn');
      const matchedAd = matchedMd.ads.find(
        (a) => a.adLord.toLowerCase() === adLord.toLowerCase()
      );
      if (!matchedAd) {
        res.status(400).json({ error: `Antardasha "${mdLord} > ${adLord}" not found.` });
        return;
      }

      const mdCache = readMdCache(bundle.profile.personId, modelProfile, matchedMd.mdLord);
      if (!mdCache) {
        res.status(400).json({
          error: `Create the one-time MD Cache for ${matchedMd.mdLord} first (via Run or Manual Fallback) before generating an ${layer} fallback prompt.`,
        });
        return;
      }

      // Ensure background non-Moon + full-Moon transits automatically
      const transitBundle = await ensureTransitBundleInBackground({
        bundle,
        mdLord: matchedMd.mdLord,
        adLord: matchedAd.adLord,
      });

      if (layer === 'AD') {
        const ageBracket = validateAgeBracket(body.ageFrom ?? 48, body.ageTo ?? 52);
        const existingAd = readAdCache(
          bundle.profile.personId,
          modelProfile,
          matchedMd.mdLord,
          matchedAd.adLord
        );
        if (existingAd) {
          res.status(409).json({
            error: `AD Cache for ${matchedMd.mdLord} > ${matchedAd.adLord} has already been created on the ${
              modelProfile === 'anthropic' ? 'Anthropic Claude' : 'Gemini'
            } profile and is locked. Consolidated Prompt / Fallback is disabled.`,
            alreadyLocked: true,
          });
          return;
        }

        const built = buildAdGenerationPrompt({
          natalCore: bundle.natalCore,
          houseStrength: bundle.houseStrengthAndStars,
          balas: bundle.ashtakavargaAndBalas,
          dashaTree: bundle.dashaMasterTree,
          vargas: bundle.vargasCatalog,
          mdLord: matchedMd.mdLord,
          adLord: matchedAd.adLord,
          ageBracket,
          mdCache,
          noMoonMacroTransit: transitBundle.noMoonMacro,
          customPrompt: typeof body.customPrompt === 'string' ? body.customPrompt : undefined,
        });
        const consolidatedPrompt = buildConsolidatedPromptText(built);

        res.json({
          layer: 'AD',
          targetLabel: `${matchedMd.mdLord} > ${matchedAd.adLord} AD (${matchedAd.startDate}..${matchedAd.endDate}) · Age ${ageBracket.from}–${ageBracket.to}`,
          consolidatedPrompt,
          charCount: consolidatedPrompt.length,
          estimatedTokens: Math.ceil(consolidatedPrompt.length / 4),
          alreadyLocked: false,
          transitInfo: {
            included: true,
            moonIncluded: false,
            monthsCount: transitBundle.metadata.monthsFound.length,
            noMoonBytes: transitBundle.metadata.noMoonBytes,
          },
          difficultyNote:
            consolidatedPrompt.length > 95000
              ? 'Note: This AD prompt includes full Moon-stripped transits (~25k+ tokens). Standard Claude/ChatGPT Plus/Gemini context windows accept it directly.'
              : undefined,
        });
        return;
      }

      // Layer === 'PD'
      const adCache = readAdCache(
        bundle.profile.personId,
        modelProfile,
        matchedMd.mdLord,
        matchedAd.adLord
      );
      if (!adCache) {
        res.status(400).json({
          error: `Create the one-time AD Cache for ${matchedMd.mdLord} > ${matchedAd.adLord} first (via Run or Manual Fallback) before generating a PD fallback prompt.`,
        });
        return;
      }

      const domainId = String(body.domainId || 'career') as DomainId;
      const domainDef = LIFELINE_DOMAINS.find((d) => d.id === domainId);
      if (!domainDef) {
        res.status(400).json({ error: `Unknown domainId "${domainId}".` });
        return;
      }

      const existingLedger = readPdDomainLedger(
        bundle.profile.personId,
        modelProfile,
        matchedMd.mdLord,
        matchedAd.adLord,
        domainDef.id
      );
      const existingPdIndices = new Set(
        (existingLedger?.pdsProcessed || []).map((p) => p.pdIndex)
      );
      const expectedPds = getExpectedOverlappingPds(matchedAd, transitBundle.rawMerged);

      const pdScope: 'single' | 'all' = body.pdScope === 'all' ? 'all' : 'single';
      const targetPdIndex = body.pdIndex ? Number(body.pdIndex) : expectedPds[0]?.index || 1;
      const adMacroNoMoonSummary = transitBundle.noMoonMacro.slice(0, 10000);

      if (pdScope === 'single') {
        const pdNode =
          matchedAd.pds.find((p) => p.index === targetPdIndex) || expectedPds[0] || matchedAd.pds[0];
        if (!pdNode) {
          res.status(400).json({ error: 'No PD slice found inside selected AD.' });
          return;
        }
        if (existingPdIndices.has(pdNode.index)) {
          res.status(409).json({
            error: `PD #${pdNode.index} (${pdNode.pdLord}) inside "${domainDef.id}.json" has already been created on Gemini and is locked.`,
            alreadyLocked: true,
          });
          return;
        }
        const pdSlice = extractPdTransitSlice(
          transitBundle.rawMerged,
          pdNode.startDate,
          pdNode.endDate,
          true
        );
        const built = buildPdLedgerPrompt({
          natalCore: bundle.natalCore,
          houseStrength: bundle.houseStrengthAndStars,
          balas: bundle.ashtakavargaAndBalas,
          vargas: bundle.vargasCatalog,
          mdLord: matchedMd.mdLord,
          adLord: matchedAd.adLord,
          pdNode,
          domain: domainDef,
          adCache,
          adMacroNoMoonSummary,
          pdTransitWithMoon: pdSlice.sliceText,
        });
        const consolidatedPrompt = buildConsolidatedPromptText(built);

        res.json({
          layer: 'PD',
          targetLabel: `${domainDef.id}.json · PD #${pdNode.index} ${pdNode.pdLord} (${pdNode.startDate}..${pdNode.endDate})`,
          consolidatedPrompt,
          charCount: consolidatedPrompt.length,
          estimatedTokens: Math.ceil(consolidatedPrompt.length / 4),
          alreadyLocked: false,
          transitInfo: {
            included: true,
            moonIncluded: true,
            monthsCount: pdSlice.overlappingMonths.length,
          },
          pdInfo: {
            domainId: domainDef.id,
            pdScope: 'single',
            pdCount: 1,
            pdIndices: [pdNode.index],
            pdLabels: [`PD #${pdNode.index} ${pdNode.pdLord}`],
          },
        });
        return;
      }

      const pdsToInclude = expectedPds.filter((p) => !existingPdIndices.has(p.index));
      if (pdsToInclude.length === 0) {
        res.status(409).json({
          error: `PD Event Ledger "${domainDef.id}.json" for ${matchedMd.mdLord} > ${matchedAd.adLord} has already completed all ${expectedPds.length} overlapping PDs on Gemini and is locked. Consolidated Prompt / Fallback is disabled.`,
          alreadyLocked: true,
        });
        return;
      }

      const pdsWithSlices = pdsToInclude.map((pdNode) => ({
        pdNode,
        pdTransitWithMoon: extractPdTransitSlice(
          transitBundle.rawMerged,
          pdNode.startDate,
          pdNode.endDate,
          true
        ).sliceText,
      }));

      const built = buildConsolidatedPdDomainFallbackPrompt({
        natalCore: bundle.natalCore,
        houseStrength: bundle.houseStrengthAndStars,
        balas: bundle.ashtakavargaAndBalas,
        vargas: bundle.vargasCatalog,
        mdLord: matchedMd.mdLord,
        adLord: matchedAd.adLord,
        pdsWithSlices,
        domain: domainDef,
        adCache,
        adMacroNoMoonSummary,
      });
      const consolidatedPrompt = buildConsolidatedPromptText(built);

      res.json({
        layer: 'PD',
        targetLabel:
          pdsToInclude.length < expectedPds.length
            ? `${domainDef.id}.json · Remaining ${pdsToInclude.length} of ${expectedPds.length} PDs in ${matchedMd.mdLord} > ${matchedAd.adLord}`
            : `${domainDef.id}.json · All ${expectedPds.length} Overlapping PDs in ${matchedMd.mdLord} > ${matchedAd.adLord}`,
        consolidatedPrompt,
        charCount: consolidatedPrompt.length,
        estimatedTokens: Math.ceil(consolidatedPrompt.length / 4),
        alreadyLocked: false,
        transitInfo: {
          included: true,
          moonIncluded: true,
          monthsCount: transitBundle.metadata.monthsFound.length,
        },
        pdInfo: {
          domainId: domainDef.id,
          pdScope: 'all',
          pdCount: pdsToInclude.length,
          pdIndices: pdsToInclude.map((p) => p.index),
          pdLabels: pdsToInclude.map((p) => `PD #${p.index} ${p.pdLord}`),
        },
        difficultyNote:
          pdsToInclude.length > 1
            ? `This consolidated PD prompt builds ${pdsToInclude.length} remaining PD slices (${pdsToInclude.map((p) => `#${p.index} ${p.pdLord}`).join(', ')}) for "${domainDef.id}.json" in a single run. If an external LLM truncates a long response, switch to "Single PD Slice" above.`
            : undefined,
      });
    } catch (err) {
      res.status(400).json({
        error:
          err instanceof Error ? err.message : 'Failed to build consolidated fallback prompt.',
      });
    }
  });

  // Manual Fallback Step 2: Parse pasted LLM JSON response, verify & create cache/ledger on disk
  app.post('/api/profiles/:personId/fallback/import', async (req, res) => {
    try {
      const bundle = loadProfileBundle(req.params.personId);
      const body = req.body || {};
      const modelProfile = validateModelProfile(body.modelProfile);
      const rawLayer = String(body.layer || 'MD').toUpperCase();
      const layer: 'MD' | 'AD' | 'PD' =
        rawLayer === 'AD' ? 'AD' : rawLayer === 'PD' ? 'PD' : 'MD';

      const rawOutput = String(body.rawOutput || '').trim();
      if (!rawOutput) {
        res.status(400).json({ error: 'Paste the JSON output from your external LLM first.' });
        return;
      }

      const rawSourceLabel = String(body.externalSourceLabel || 'manual-fallback')
        .trim()
        .replace(/[^A-Za-z0-9._:/ -]/g, '')
        .slice(0, 48);
      const modelUsed = rawSourceLabel
        ? rawSourceLabel.toLowerCase().startsWith('fallback')
          ? rawSourceLabel
          : `fallback:${rawSourceLabel}`
        : 'fallback:external-llm';

      let parsedRaw: Record<string, unknown>;
      try {
        parsedRaw = extractJsonObject<Record<string, unknown>>(rawOutput);
      } catch (parseErr) {
        res.status(422).json({
          error: `${
            parseErr instanceof Error ? parseErr.message : 'Invalid JSON output.'
          } Check that you copied the complete JSON from the opening "{" to the final "}" without truncation.`,
        });
        return;
      }

      const mdLord = String(body.mdLord || 'Venus');
      const matchedMd = bundle.dashaMasterTree.mahadashas.find(
        (m) => m.mdLord.toLowerCase() === mdLord.toLowerCase()
      );
      if (!matchedMd) {
        res.status(400).json({ error: `Mahadasha "${mdLord}" not found in Dasha tree.` });
        return;
      }

      if (layer === 'MD') {
        const ageBracket = validateAgeBracket(body.ageFrom ?? 42, body.ageTo ?? 62);
        const existingMd = readMdCache(bundle.profile.personId, modelProfile, matchedMd.mdLord);
        if (existingMd) {
          res.status(409).json({
            error: `MD Cache for ${matchedMd.mdLord} has already been created on the ${
              modelProfile === 'anthropic' ? 'Anthropic Claude' : 'Gemini'
            } profile and cannot be recreated.`,
          });
          return;
        }

        const rawDomains = Array.isArray(parsedRaw.domains) ? parsedRaw.domains : [];
        if (rawDomains.length === 0) {
          res.status(422).json({
            error:
              'Pasted JSON is missing a non-empty "domains" array required for Layer-2 MD Cache.',
          });
          return;
        }

        const normalizedDomains: MdCacheArtifact['domains'] = rawDomains.map((d, dIdx) => {
          const domObj = (d || {}) as Record<string, unknown>;
          const domainIdRaw = String(domObj.domainId || LIFELINE_DOMAINS[dIdx]?.id || 'career') as DomainId;
          const domDef = LIFELINE_DOMAINS.find((ld) => ld.id === domainIdRaw);
          const scenariosRaw = Array.isArray(domObj.scenarios) ? domObj.scenarios : [];

          return {
            domainId: domDef?.id || domainIdRaw,
            domainName: String(domObj.domainName || domDef?.name || domainIdRaw),
            baselinePromiseScore: Number.isFinite(Number(domObj.baselinePromiseScore))
              ? Number(domObj.baselinePromiseScore)
              : 50,
            scenarios: scenariosRaw.map((s, sIdx) => {
              const sc = (s || {}) as Record<string, unknown>;
              return {
                scenarioId: String(sc.scenarioId || domDef?.scenarios[sIdx]?.id || `S${dIdx + 1}.${sIdx + 1}`),
                scenarioLabel: String(
                  sc.scenarioLabel || domDef?.scenarios[sIdx]?.label || 'Scenario'
                ),
                corridorId: String(
                  sc.corridorId ||
                    `${matchedMd.mdLord.slice(0, 3).toUpperCase()}-${String(domainIdRaw).slice(0, 3).toUpperCase()}-${String(sc.scenarioId || sIdx + 1)}-C1`
                ),
                polarity: String(sc.polarity || 'Mixed'),
                ageRelevance: String(sc.ageRelevance || 'Primary'),
                activatedHouses: Array.isArray(sc.activatedHouses)
                  ? sc.activatedHouses.map(String)
                  : [],
                vargaConfirmations: Array.isArray(sc.vargaConfirmations)
                  ? sc.vargaConfirmations.map(String)
                  : [],
                macroPromise: String(sc.macroPromise || ''),
              };
            }),
          };
        });

        const totalScenarios = normalizedDomains.reduce((sum, d) => sum + d.scenarios.length, 0);
        if (totalScenarios === 0) {
          res.status(422).json({
            error: 'Parsed domains contain 0 scenarios. Ensure the LLM populated scenarios.',
          });
          return;
        }

        const rawProfile = (parsedRaw.mdLordProfile || {}) as Record<string, unknown>;
        const artifact: MdCacheArtifact = {
          layer: 'LAYER_2_MD_CACHE',
          modelProfile,
          modelUsed,
          profileCode: bundle.profile.personId,
          mdLord: matchedMd.mdLord,
          mdSpan: `${matchedMd.startDate}..${matchedMd.endDate}`,
          ageBracket,
          generatedAt: new Date().toISOString(),
          transitIncluded: false,
          mdLordProfile: {
            d1Placement: String(rawProfile.d1Placement || `${matchedMd.mdLord} Natal Placement`),
            ownsHouses: Array.isArray(rawProfile.ownsHouses)
              ? rawProfile.ownsHouses.map(String)
              : [],
            nakshatraDispositorChain: String(rawProfile.nakshatraDispositorChain || '-'),
            shadbalaAndVimsopaka: String(rawProfile.shadbalaAndVimsopaka || '-'),
            macroTheme: String(rawProfile.macroTheme || 'Imported via manual fallback.'),
          },
          domains: normalizedDomains,
        };

        saveMdCache(bundle.profile.personId, artifact);
        const fileKey = validateSafeKey(matchedMd.mdLord.toLowerCase(), 'mdLord');
        const filePath = `data/profiles/${bundle.profile.personId}/caches/${modelProfile}/md_${fileKey}.json`;
        const warnings: string[] = [];
        if (normalizedDomains.length < 7) {
          warnings.push(`Expected 7 domains; imported ${normalizedDomains.length}.`);
        }
        if (totalScenarios < 27) {
          warnings.push(`Expected 27 scenarios; imported ${totalScenarios}.`);
        }

        res.json({
          artifact,
          verification: {
            ok: true,
            layer: 'MD',
            filePath,
            summaryText: `MD Cache created & locked for ${matchedMd.mdLord} (${normalizedDomains.length} domains, ${totalScenarios} scenarios, Moon excluded).`,
            warnings,
            bytes: Buffer.byteLength(JSON.stringify(artifact, null, 2), 'utf8'),
          },
        });
        return;
      }

      const adLord = String(body.adLord || matchedMd.ads[0]?.adLord || 'Saturn');
      const matchedAd = matchedMd.ads.find(
        (a) => a.adLord.toLowerCase() === adLord.toLowerCase()
      );
      if (!matchedAd) {
        res.status(400).json({ error: `Antardasha "${mdLord} > ${adLord}" not found.` });
        return;
      }

      if (layer === 'AD') {
        const ageBracket = validateAgeBracket(body.ageFrom ?? 48, body.ageTo ?? 52);
        const mdCache = readMdCache(bundle.profile.personId, modelProfile, matchedMd.mdLord);
        if (!mdCache) {
          res.status(400).json({
            error: `Create the one-time MD Cache for ${matchedMd.mdLord} first before importing AD Cache.`,
          });
          return;
        }
        const existingAd = readAdCache(
          bundle.profile.personId,
          modelProfile,
          matchedMd.mdLord,
          matchedAd.adLord
        );
        if (existingAd) {
          res.status(409).json({
            error: `AD Cache for ${matchedMd.mdLord} > ${matchedAd.adLord} has already been created on the ${
              modelProfile === 'anthropic' ? 'Anthropic Claude' : 'Gemini'
            } profile and cannot be recreated.`,
          });
          return;
        }

        const rawDomains = Array.isArray(parsedRaw.domains) ? parsedRaw.domains : [];
        if (rawDomains.length === 0) {
          res.status(422).json({
            error:
              'Pasted JSON is missing a non-empty "domains" array required for Layer-3 AD Cache.',
          });
          return;
        }

        const normalizedDomains: AdCacheArtifact['domains'] = rawDomains.map((d, dIdx) => {
          const domObj = (d || {}) as Record<string, unknown>;
          const domainIdRaw = String(domObj.domainId || LIFELINE_DOMAINS[dIdx]?.id || 'career') as DomainId;
          const domDef = LIFELINE_DOMAINS.find((ld) => ld.id === domainIdRaw);
          const scenariosRaw = Array.isArray(domObj.scenarios) ? domObj.scenarios : [];

          return {
            domainId: domDef?.id || domainIdRaw,
            scenarios: scenariosRaw.map((s, sIdx) => {
              const sc = (s || {}) as Record<string, unknown>;
              const scenarioId = String(
                sc.scenarioId || domDef?.scenarios[sIdx]?.id || `S${dIdx + 1}.${sIdx + 1}`
              );
              return {
                scenarioId,
                parentCorridorId: String(
                  sc.parentCorridorId ||
                    `${matchedMd.mdLord.slice(0, 3).toUpperCase()}-${String(domainIdRaw).slice(0, 3).toUpperCase()}-${scenarioId}-C1`
                ),
                adCorridorId: String(
                  sc.adCorridorId ||
                    `${matchedMd.mdLord.slice(0, 3).toUpperCase()}-${matchedAd.adLord.slice(0, 3).toUpperCase()}-${String(domainIdRaw).slice(0, 3).toUpperCase()}-${scenarioId}`
                ),
                activationState: String(sc.activationState || 'Mixed_Tension'),
                adUnfoldingNarrative: String(sc.adUnfoldingNarrative || ''),
              };
            }),
          };
        });

        const totalScenarios = normalizedDomains.reduce((sum, d) => sum + d.scenarios.length, 0);
        if (totalScenarios === 0) {
          res.status(422).json({
            error: 'Parsed AD domains contain 0 scenarios. Ensure the LLM populated scenarios.',
          });
          return;
        }

        const adKey = makeAdKey(matchedMd.mdLord, matchedAd.adLord);
        const transitBundle = readTransitBundle(bundle.profile.personId, adKey);
        const rawChamber = (parsedRaw.adChamber || {}) as Record<string, unknown>;

        const artifact: AdCacheArtifact = {
          layer: 'LAYER_3_AD_CACHE',
          modelProfile,
          modelUsed,
          profileCode: bundle.profile.personId,
          mdLord: matchedMd.mdLord,
          adLord: matchedAd.adLord,
          adSpan: `${matchedAd.startDate}..${matchedAd.endDate}`,
          ageBracket,
          generatedAt: new Date().toISOString(),
          transitIncluded: Boolean(transitBundle),
          adChamber: {
            adLordPlacement: String(
              rawChamber.adLordPlacement || `${matchedAd.adLord} AD Chamber`
            ),
            ruledHouses: Array.isArray(rawChamber.ruledHouses)
              ? rawChamber.ruledHouses.map(String)
              : [],
            mdAdAxis: String(rawChamber.mdAdAxis || '-'),
            netChamberTone: String(
              rawChamber.netChamberTone || 'Imported via manual fallback.'
            ),
          },
          macroTransitHighlights: Array.isArray(parsedRaw.macroTransitHighlights)
            ? parsedRaw.macroTransitHighlights.map(String)
            : [],
          domains: normalizedDomains,
        };

        saveAdCache(bundle.profile.personId, artifact);
        const filePath = `data/profiles/${bundle.profile.personId}/caches/${modelProfile}/ad_${adKey}.json`;
        const warnings: string[] = [];
        if (normalizedDomains.length < 7) {
          warnings.push(`Expected 7 domains; imported ${normalizedDomains.length}.`);
        }
        if (totalScenarios < 27) {
          warnings.push(`Expected 27 scenarios; imported ${totalScenarios}.`);
        }

        res.json({
          artifact,
          verification: {
            ok: true,
            layer: 'AD',
            filePath,
            summaryText: `AD Cache created & locked for ${matchedMd.mdLord} > ${matchedAd.adLord} (${normalizedDomains.length} domains, ${totalScenarios} scenarios, Moon excluded).`,
            warnings,
            bytes: Buffer.byteLength(JSON.stringify(artifact, null, 2), 'utf8'),
          },
        });
        return;
      }

      // Layer === 'PD'
      const mdCache = readMdCache(bundle.profile.personId, modelProfile, matchedMd.mdLord);
      const adCache = readAdCache(
        bundle.profile.personId,
        modelProfile,
        matchedMd.mdLord,
        matchedAd.adLord
      );
      if (!mdCache || !adCache) {
        res.status(400).json({
          error: `Create both MD Cache (${matchedMd.mdLord}) and AD Cache (${matchedMd.mdLord} > ${matchedAd.adLord}) first before importing PD Event Ledgers.`,
        });
        return;
      }

      const domainId = String(body.domainId || parsedRaw.domainId || 'career') as DomainId;
      const domainDef = LIFELINE_DOMAINS.find((d) => d.id === domainId);
      if (!domainDef) {
        res.status(400).json({ error: `Unknown domainId "${domainId}".` });
        return;
      }

      const rawTriggers = Array.isArray(parsedRaw.triggers) ? parsedRaw.triggers : [];
      if (rawTriggers.length === 0) {
        res.status(422).json({
          error:
            'Pasted PD JSON is missing a non-empty "triggers" array. Ensure the LLM emitted event triggers.',
        });
        return;
      }

      const pdScope: 'single' | 'all' = body.pdScope === 'all' ? 'all' : 'single';
      const fallbackPdNode =
        matchedAd.pds.find(
          (p) => p.index === Number(body.pdIndex || parsedRaw.pdIndex || 0)
        ) || matchedAd.pds[0];

      const adKey = makeAdKey(matchedMd.mdLord, matchedAd.adLord);
      const transitBundle = readTransitBundle(bundle.profile.personId, adKey);
      const expectedPds = transitBundle
        ? getExpectedOverlappingPds(matchedAd, transitBundle.rawMerged)
        : matchedAd.pds;

      const existingLedger = readPdDomainLedger(
        bundle.profile.personId,
        modelProfile,
        matchedMd.mdLord,
        matchedAd.adLord,
        domainDef.id
      );
      const existingPdIndices = new Set(
        (existingLedger?.pdsProcessed || []).map((p) => p.pdIndex)
      );

      if (pdScope === 'single') {
        if (!fallbackPdNode) {
          res.status(400).json({ error: 'Selected PD slice was not found inside this AD.' });
          return;
        }
        if (existingPdIndices.has(fallbackPdNode.index)) {
          res.status(409).json({
            error: `PD #${fallbackPdNode.index} (${fallbackPdNode.pdLord}) inside "${domainDef.id}.json" has already been created on Gemini and is locked.`,
          });
          return;
        }
      } else {
        const remainingAllPds = expectedPds.filter((p) => !existingPdIndices.has(p.index));
        if (remainingAllPds.length === 0) {
          res.status(409).json({
            error: `PD Event Ledger "${domainDef.id}.json" for ${matchedMd.mdLord} > ${matchedAd.adLord} has already completed all ${expectedPds.length} overlapping PDs on Gemini and is locked.`,
          });
          return;
        }
      }

      const processedMap = new Map<
        number,
        {
          pdIndex: number;
          pdLord: string;
          pdSpan: string;
          triggerCount: number;
          pdCapabilitySummary: string;
        }
      >();
      if (existingLedger) {
        for (const p of existingLedger.pdsProcessed) {
          processedMap.set(p.pdIndex, p);
        }
      }

      const capSummaryMap = new Map<number, string>();
      if (Array.isArray(parsedRaw.pdsProcessed)) {
        for (const pItem of parsedRaw.pdsProcessed) {
          const obj = (pItem || {}) as Record<string, unknown>;
          const idx = Number(obj.pdIndex);
          if (Number.isFinite(idx) && typeof obj.pdCapabilitySummary === 'string') {
            capSummaryMap.set(idx, obj.pdCapabilitySummary);
          }
        }
      }
      if (typeof parsedRaw.pdCapabilitySummary === 'string' && fallbackPdNode) {
        capSummaryMap.set(fallbackPdNode.index, parsedRaw.pdCapabilitySummary);
      }

      const importedTriggers: EventTriggerEntry[] = [];
      const touchedPdIndices = new Set<number>();

      rawTriggers.forEach((rawT, idx) => {
        const t = (rawT || {}) as Record<string, unknown>;
        const rawIdx = Number(t.pdIndex);
        const rawLord = String(t.pdLord || '').trim().toLowerCase();

        const matchedNode =
          (Number.isFinite(rawIdx) ? matchedAd.pds.find((p) => p.index === rawIdx) : undefined) ||
          (rawLord ? matchedAd.pds.find((p) => p.pdLord.toLowerCase() === rawLord) : undefined) ||
          fallbackPdNode;

        const pdIdx = matchedNode?.index || rawIdx || 1;
        if (pdScope === 'all' && existingPdIndices.has(pdIdx)) {
          return;
        }

        const pdLordName = matchedNode?.pdLord || String(t.pdLord || 'Mercury');
        const pdSpan = matchedNode
          ? `${matchedNode.startDate}..${matchedNode.endDate}`
          : String(t.dateWindow || '');
        touchedPdIndices.add(pdIdx);

        const rawPol = String(t.polarity || 'Mixed');
        const polarity: EventTriggerEntry['polarity'] =
          rawPol === 'Breakthrough' ||
          rawPol === 'Supportive' ||
          rawPol === 'Caution' ||
          rawPol === 'Friction'
            ? rawPol
            : 'Mixed';

        importedTriggers.push({
          triggerId:
            typeof t.triggerId === 'string' && t.triggerId.trim()
              ? t.triggerId.trim()
              : `PD${pdIdx}-${domainDef.id.slice(0, 3).toUpperCase()}-${String(idx + 1).padStart(3, '0')}`,
          pdIndex: pdIdx,
          pdLord: pdLordName,
          domainId: domainDef.id,
          scenarioId: String(t.scenarioId || domainDef.scenarios[0]?.id || 'S1.1'),
          corridorId: String(
            t.corridorId ||
              `${matchedMd.mdLord.slice(0, 3).toUpperCase()}-${matchedAd.adLord.slice(0, 3).toUpperCase()}-${domainDef.id.slice(0, 3).toUpperCase()}`
          ),
          dateWindow: String(t.dateWindow || pdSpan),
          primaryTrigger: String(t.primaryTrigger || 'PAR / Gate Hit'),
          lunarContext: String(t.lunarContext || 'Moon Included (Tara / Chandra Bala)'),
          polarity,
          eventDescription: String(t.eventDescription || ''),
        });
      });

      if (importedTriggers.length === 0) {
        res.status(422).json({
          error: 'All PDs in this pasted output are already created and locked in this domain ledger.',
        });
        return;
      }

      const retainedTriggers = existingLedger
        ? existingLedger.triggers.filter((t) => !touchedPdIndices.has(t.pdIndex))
        : [];
      const mergedTriggers = [...retainedTriggers, ...importedTriggers];

      for (const pdIdx of touchedPdIndices) {
        const pdNode = matchedAd.pds.find((p) => p.index === pdIdx);
        const countForPd = importedTriggers.filter((t) => t.pdIndex === pdIdx).length;
        processedMap.set(pdIdx, {
          pdIndex: pdIdx,
          pdLord: pdNode?.pdLord || `PD #${pdIdx}`,
          pdSpan: pdNode ? `${pdNode.startDate}..${pdNode.endDate}` : '',
          triggerCount: countForPd,
          pdCapabilitySummary:
            capSummaryMap.get(pdIdx) ||
            `Imported via manual fallback for ${pdNode?.pdLord || `PD #${pdIdx}`} in ${domainDef.name}.`,
        });
      }

      const pdsProcessed = Array.from(processedMap.values()).sort(
        (a, b) => a.pdIndex - b.pdIndex
      );

      const savedLedger = savePdDomainLedger(bundle.profile.personId, {
        layer: 'LAYER_4_5_DOMAIN_LEDGER',
        modelProfile,
        modelUsed,
        profileCode: bundle.profile.personId,
        mdLord: matchedMd.mdLord,
        adLord: matchedAd.adLord,
        adSpan: `${matchedAd.startDate}..${matchedAd.endDate}`,
        domainId: domainDef.id,
        domainName: domainDef.name,
        fileName: `${domainDef.id}.json`,
        bytes: 0,
        generatedAt: new Date().toISOString(),
        pdsProcessed,
        totalTriggers: mergedTriggers.length,
        triggers: mergedTriggers,
      });

      const filePath = `data/profiles/${bundle.profile.personId}/caches/${modelProfile}/ledgers/${adKey}/${savedLedger.fileName}`;

      res.json({
        ledger: savedLedger,
        verification: {
          ok: true,
          layer: 'PD',
          filePath,
          summaryText: `PD Event Ledger "${savedLedger.fileName}" updated with ${importedTriggers.length} trigger(s) across ${touchedPdIndices.size} PD(s). Total in file: ${savedLedger.totalTriggers} triggers across ${pdsProcessed.length} PDs (${(savedLedger.bytes / 1024).toFixed(1)} KB).`,
          warnings: [],
          bytes: savedLedger.bytes,
        },
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Manual fallback cache import failed.',
      });
    }
  });

  // Downstream Runtime Q&A: auto-routes question + month across saved Per-Domain Event Ledger JSON files
  app.post('/api/profiles/:personId/qa', async (req, res) => {
    req.setTimeout(0);
    res.setTimeout(0);
    try {
      const bundle = loadProfileBundle(req.params.personId);
      const body = req.body || {};
      const modelProfile = validateModelProfile(body.modelProfile);
      const question = String(body.question || '').trim();
      if (!question) {
        res.status(400).json({ error: 'Enter a question to query the Domain Ledger.' });
        return;
      }

      const explicitMonth =
        typeof body.targetMonth === 'string' && body.targetMonth.trim()
          ? body.targetMonth.trim()
          : undefined;
      const monthWindow = parseTargetMonthWindow(question, explicitMonth);

      const requestedDomainFilters: DomainId[] = Array.isArray(body.domainFilters)
        ? Array.from(
            new Set(
              body.domainFilters
                .map((d: unknown) => String(d || '').trim() as DomainId)
                .filter((d: DomainId) => VALID_DOMAIN_IDS.has(d))
            )
          )
        : [];
      const domainFilter = String(body.domainFilter || 'auto');
      const parsedSingleOrCsv: DomainId[] =
        domainFilter !== 'auto'
          ? Array.from(
              new Set(
                domainFilter
                  .split(',')
                  .map((d) => d.trim() as DomainId)
                  .filter((d) => VALID_DOMAIN_IDS.has(d))
              )
            )
          : [];
      const explicitDomains =
        requestedDomainFilters.length > 0 ? requestedDomainFilters : parsedSingleOrCsv;
      const isAutoDomain = explicitDomains.length === 0;
      const targetDomains: DomainId[] = isAutoDomain
        ? inferRelevantDomains(question)
        : explicitDomains;

      const requestedMd = String(body.mdLord || 'auto').trim();
      const requestedAd = String(body.adLord || 'auto').trim();
      const hasPinnedAd = Boolean(
        requestedMd &&
          requestedMd.toLowerCase() !== 'auto' &&
          requestedAd &&
          requestedAd.toLowerCase() !== 'auto'
      );

      const findAdSpanInTree = (
        mdLord: string,
        adLord: string
      ): { startDate: string; endDate: string } | null => {
        const md = bundle.dashaMasterTree.mahadashas.find(
          (m) => m.mdLord.toLowerCase() === mdLord.toLowerCase()
        );
        const ad = md?.ads.find((a) => a.adLord.toLowerCase() === adLord.toLowerCase());
        return ad ? { startDate: ad.startDate, endDate: ad.endDate } : null;
      };

      const profileLabelText = modelProfile === 'anthropic' ? 'Anthropic Claude' : 'Gemini';
      const allProfileLedgers = listProfileCaches(bundle.profile.personId)[modelProfile]
        .domainLedgers;
      const domainLedgersForDomains = allProfileLedgers
        .filter((l) => targetDomains.includes(l.domainId))
        .sort((a, b) => {
          const spanA = findAdSpanInTree(a.mdLord, a.adLord)?.startDate || a.adSpan;
          const spanB = findAdSpanInTree(b.mdLord, b.adLord)?.startDate || b.adSpan;
          return spanA.localeCompare(spanB) || a.domainId.localeCompare(b.domainId);
        });

      let loadedLedgers: PdDomainLedgerArtifact[] = [];

      if (hasPinnedAd) {
        loadedLedgers = domainLedgersForDomains.filter(
          (l) =>
            l.mdLord.toLowerCase() === requestedMd.toLowerCase() &&
            l.adLord.toLowerCase() === requestedAd.toLowerCase()
        );
        if (loadedLedgers.length === 0) {
          res.status(404).json({
            error: `No ${profileLabelText} Domain Ledger file (${targetDomains
              .map((d) => `${d}.json`)
              .join(', ')}) found for ${requestedMd} > ${requestedAd}. Generate that Domain Ledger in Pipeline first.`,
          });
          return;
        }
      } else {
        if (domainLedgersForDomains.length === 0) {
          let overlappingHint = '';
          if (monthWindow?.startDate && monthWindow?.endDate) {
            const matches: string[] = [];
            for (const md of bundle.dashaMasterTree.mahadashas) {
              for (const ad of md.ads) {
                if (ad.endDate >= monthWindow.startDate && ad.startDate <= monthWindow.endDate) {
                  matches.push(`${md.mdLord} > ${ad.adLord} (${ad.startDate}..${ad.endDate})`);
                }
              }
            }
            if (matches.length > 0) {
              overlappingHint = ` Overlapping Dasha window(s) for ${monthWindow.label}: ${matches.join(', ')}.`;
            }
          }
          res.status(404).json({
            error: `No ${profileLabelText} Domain Ledger file (${targetDomains
              .map((d) => `${d}.json`)
              .join(', ')}) has been generated yet.${overlappingHint} Generate that Domain Ledger in Pipeline first.`,
          });
          return;
        }

        if (monthWindow && monthWindow.startDate && monthWindow.endDate) {
          loadedLedgers = domainLedgersForDomains.filter((l) => {
            const adSpan = findAdSpanInTree(l.mdLord, l.adLord);
            const spanOverlaps = adSpan
              ? monthWindow.isForwardLooking
                ? adSpan.endDate >= monthWindow.startDate
                : adSpan.endDate >= monthWindow.startDate && adSpan.startDate <= monthWindow.endDate
              : false;
            const triggerOverlaps = l.triggers.some((t) =>
              triggerMatchesMonthWindow(t.dateWindow, monthWindow)
            );
            return spanOverlaps || triggerOverlaps;
          });

          if (loadedLedgers.length === 0) {
            const treeWindows: string[] = [];
            for (const md of bundle.dashaMasterTree.mahadashas) {
              for (const ad of md.ads) {
                if (ad.endDate >= monthWindow.startDate && ad.startDate <= monthWindow.endDate) {
                  treeWindows.push(`${md.mdLord} > ${ad.adLord} (${ad.startDate}..${ad.endDate})`);
                }
              }
            }
            res.status(404).json({
              error: `No generated ${profileLabelText} ledger (${targetDomains
                .map((d) => `${d}.json`)
                .join(', ')}) covers ${monthWindow.label}${
                treeWindows.length > 0
                  ? ` — that month falls inside ${treeWindows.join(', ')}`
                  : ''
              }. Generate that window's PD ledgers in Pipeline first.`,
            });
            return;
          }
        } else if (monthWindow && monthWindow.monthNumber !== null) {
          const withMonthMatch = domainLedgersForDomains.filter((l) =>
            l.triggers.some((t) => triggerMatchesMonthWindow(t.dateWindow, monthWindow))
          );
          loadedLedgers =
            withMonthMatch.length > 0 ? withMonthMatch : domainLedgersForDomains;
        } else {
          loadedLedgers = domainLedgersForDomains;
        }
      }

      let adCache: AdCacheArtifact | null = null;
      for (const ledger of loadedLedgers) {
        const candidate = readAdCache(
          bundle.profile.personId,
          modelProfile,
          ledger.mdLord,
          ledger.adLord
        );
        if (candidate) {
          adCache = candidate;
          break;
        }
      }

      const settings = readSettings();
      const providerOverride =
        body.providerOverride === 'anthropic' ||
        body.providerOverride === 'private' ||
        body.providerOverride === 'gemini'
          ? body.providerOverride
          : settings.qaProvider;
      const targetMode: 'local' | 'public' = providerOverride === 'private' ? 'local' : 'public';

      const extractStartDate = (dateWindow: string): string => {
        const match = String(dateWindow || '').match(/\d{4}-\d{2}-\d{2}/);
        return match ? match[0] : '9999-99-99';
      };

      const rawAllTriggers = loadedLedgers.flatMap((l) => l.triggers);
      const allTriggers =
        loadedLedgers.length > 1
          ? [...rawAllTriggers].sort(
              (a, b) =>
                extractStartDate(a.dateWindow).localeCompare(extractStartDate(b.dateWindow)) ||
                a.pdIndex - b.pdIndex ||
                a.domainId.localeCompare(b.domainId)
            )
          : rawAllTriggers;
      const totalInFiles = allTriggers.length;
      const fullFileLimit = Math.max(totalInFiles, 1);
      const { selected: triggersToScan, monthMatchedCount, monthCoverageNote } =
        selectTriggersForQa({
          triggers: allTriggers,
          question,
          monthWindow,
          maxCount: fullFileLimit,
        });

      const resolvedAdWindows = Array.from(
        new Set(loadedLedgers.map((l) => `${l.mdLord} > ${l.adLord} (${l.adSpan})`))
      );
      const domainMode: 'auto' | 'single' | 'hybrid' = isAutoDomain
        ? 'auto'
        : targetDomains.length > 1
          ? 'hybrid'
          : 'single';
      const routingSummary = {
        autoRoutedDasha: !hasPinnedAd,
        autoRoutedDomain: isAutoDomain,
        domainMode,
        targetMonthLabel: monthWindow ? monthWindow.label : 'All Generated Windows',
        yearMonthKeys: monthWindow ? monthWindow.yearMonthKeys : [],
        isForwardLooking: monthWindow ? monthWindow.isForwardLooking : false,
        monthMatchedCount,
        monthCoverageNote,
        resolvedAdWindows,
        targetMode,
      };

      const modelLabel = `${profileLabelText} (${loadedLedgers[0].modelUsed})`;

      if (body.previewOnly === true) {
        const localSelection = selectTriggersForQa({
          triggers: allTriggers,
          question,
          monthWindow,
          maxCount: fullFileLimit,
        });
        const publicSelection = selectTriggersForQa({
          triggers: allTriggers,
          question,
          monthWindow,
          maxCount: fullFileLimit,
        });

        const localPrompt = buildRuntimeQaPrompt({
          question,
          profileCode: bundle.profile.personId,
          modelProfileLabel: modelLabel,
          adCache,
          domainLedgers: loadedLedgers,
          triggersToScan: localSelection.selected,
          monthWindow,
          monthMatchedCount: localSelection.monthMatchedCount,
          monthCoverageNote: localSelection.monthCoverageNote,
          targetMode: 'local',
        });

        const publicPrompt = buildRuntimeQaPrompt({
          question,
          profileCode: bundle.profile.personId,
          modelProfileLabel: modelLabel,
          adCache,
          domainLedgers: loadedLedgers,
          triggersToScan: publicSelection.selected,
          monthWindow,
          monthMatchedCount: publicSelection.monthMatchedCount,
          monthCoverageNote: publicSelection.monthCoverageNote,
          targetMode: 'public',
        });

        res.json({
          previewOnly: true,
          sourceProfile: modelProfile,
          matchedDomains: Array.from(new Set(loadedLedgers.map((l) => l.domainId))),
          ledgerFilesRead: loadedLedgers.map((l) => `${l.mdLord}>${l.adLord}/${l.fileName}`),
          ledgerBytesRead: loadedLedgers.reduce((acc, l) => acc + l.bytes, 0),
          triggersScannedCount: triggersToScan.length,
          totalLedgerTriggers: totalInFiles,
          routingSummary,
          prompts: {
            local: {
              ...localPrompt,
              triggersIncluded: localSelection.selected.length,
            },
            public: {
              ...publicPrompt,
              triggersIncluded: publicSelection.selected.length,
            },
          },
        });
        return;
      }

      const built = buildRuntimeQaPrompt({
        question,
        profileCode: bundle.profile.personId,
        modelProfileLabel: modelLabel,
        adCache,
        domainLedgers: loadedLedgers,
        triggersToScan,
        monthWindow,
        monthMatchedCount,
        monthCoverageNote,
        targetMode,
      });

      const qaResult = await runQaLlm({
        provider: providerOverride,
        systemInstruction: built.systemInstruction,
        userPrompt: built.userPrompt,
      });

      type RawQaAnswerShape = {
        verdictSummary?: string;
        supportedInAd?: boolean;
        matchedDomainIds?: string[];
        matchedScenarioIds?: string[];
        possibilitiesAndHow?: Array<{
          optionRank?: number;
          optionLabel?: string;
          possibility?: string;
          scenarioId?: string;
          likelihood?: string;
          howItWillHappen?: string;
          keyWindows?: string;
          timelineMilestones?: Array<{
            dateWindow?: string;
            pdLabel?: string;
            phaseNote?: string;
          }>;
        }>;
        recommendedWindows?: Array<{
          eventNumber?: number;
          pdLabel?: string;
          dateWindow?: string;
          corridorId?: string;
          trigger?: string;
          polarity?: string;
          meaning?: string;
        }>;
        caveatsAndScenarios?: string;
      };

      let rawAnswer: RawQaAnswerShape;
      let parseRecoveredNote: string | null = null;
      try {
        rawAnswer = extractJsonObject<RawQaAnswerShape>(qaResult.text);
      } catch (parseErr) {
        parseRecoveredNote =
          parseErr instanceof Error ? parseErr.message : 'Non-JSON model response';
        rawAnswer = {
          verdictSummary: qaResult.text.trim(),
          supportedInAd: true,
          matchedDomainIds: Array.from(new Set(loadedLedgers.map((l) => l.domainId))),
          matchedScenarioIds: [],
          possibilitiesAndHow: [],
          recommendedWindows: [],
          caveatsAndScenarios: `Note: Raw model response preserved automatically (${parseRecoveredNote}) so no output was lost.`,
        };
      }

      const ordinalLabel = (index: number): string => {
        const names = [
          'First Option',
          'Second Option',
          'Third Option',
          'Fourth Option',
          'Fifth Option',
          'Sixth Option',
        ];
        return names[index] || `Option ${index + 1}`;
      };

      const likelihoodRank = (raw: string): number => {
        const v = raw.trim().toLowerCase();
        if (/\b(very\s+high|high|strong|primary)\b/.test(v)) return 0;
        if (/\b(moderate|medium|secondary|mixed)\b/.test(v)) return 1;
        return 2;
      };

      const inferPolarityFromLedger = (dateWin: string, triggerText: string, meaningText: string): string => {
        const match = triggersToScan.find(
          (t) =>
            (dateWin && t.dateWindow === dateWin) ||
            (triggerText && t.primaryTrigger.toLowerCase() === triggerText.toLowerCase())
        );
        if (match?.polarity) return match.polarity;
        const combined = `${triggerText} ${meaningText}`.toLowerCase();
        if (/\bbreakthrough\b/.test(combined)) return 'Breakthrough';
        if (/\b(caution|friction|delay|risk|conflict)\b/.test(combined)) return 'Caution';
        return 'Supportive';
      };

      const rawWindows = Array.isArray(rawAnswer.recommendedWindows)
        ? rawAnswer.recommendedWindows.map((w) => {
            const dateWindow = String(w?.dateWindow || '').trim();
            const trigger = String(w?.trigger || '').trim();
            const meaning = String(w?.meaning || '').trim();
            const rawPol = String(w?.polarity || '').trim();
            const polarity =
              rawPol === 'Breakthrough' ||
              rawPol === 'Supportive' ||
              rawPol === 'Mixed' ||
              rawPol === 'Caution' ||
              rawPol === 'Friction'
                ? rawPol
                : inferPolarityFromLedger(dateWindow, trigger, meaning);
            return {
              pdLabel: String(w?.pdLabel || '').trim() || 'Routed PD',
              dateWindow,
              corridorId: String(w?.corridorId || '').trim(),
              trigger,
              polarity,
              meaning,
            };
          })
        : [];

      const sortedWindows = [...rawWindows]
        .sort((a, b) => a.dateWindow.localeCompare(b.dateWindow))
        .map((w, idx) => ({
          eventNumber: idx + 1,
          ...w,
        }));

      const rawOptions = Array.isArray(rawAnswer.possibilitiesAndHow)
        ? rawAnswer.possibilitiesAndHow
        : [];

      const mappedOptions = rawOptions.map((item, idx) => {
        const cleanedKeyWindows = String(item?.keyWindows || '')
          .replace(/\(\s*PD\s*#\d+[^)]*\)/gi, '')
          .replace(/\s{2,}/g, ' ')
          .trim();
        const milestones = Array.isArray(item?.timelineMilestones)
          ? item.timelineMilestones
              .filter((m) => m && (m.dateWindow || m.phaseNote))
              .map((m) => ({
                dateWindow: String(m.dateWindow || '').trim(),
                pdLabel: '',
                phaseNote: String(m.phaseNote || '').trim(),
              }))
          : [];
        return {
          originalIdx: idx,
          possibility: String(item?.possibility || '').trim() || ordinalLabel(idx),
          scenarioId: String(item?.scenarioId || '').trim() || 'General',
          likelihood: String(item?.likelihood || '').trim() || 'Moderate',
          howItWillHappen: String(item?.howItWillHappen || '').trim(),
          keyWindows: cleanedKeyWindows,
          timelineMilestones: milestones,
        };
      });

      const normalizedOptions = mappedOptions
        .sort(
          (a, b) =>
            likelihoodRank(a.likelihood) - likelihoodRank(b.likelihood) ||
            a.originalIdx - b.originalIdx
        )
        .map(({ originalIdx: _ignored, ...rest }, sortedIdx) => ({
          optionRank: sortedIdx + 1,
          optionLabel: ordinalLabel(sortedIdx),
          ...rest,
        }));

      const parsedAnswer = {
        verdictSummary: String(rawAnswer.verdictSummary || '').trim(),
        supportedInAd: Boolean(rawAnswer.supportedInAd),
        matchedDomainIds: Array.isArray(rawAnswer.matchedDomainIds)
          ? rawAnswer.matchedDomainIds.map(String)
          : Array.from(new Set(loadedLedgers.map((l) => l.domainId))),
        matchedScenarioIds: Array.isArray(rawAnswer.matchedScenarioIds)
          ? rawAnswer.matchedScenarioIds.map(String)
          : [],
        possibilitiesAndHow: normalizedOptions,
        recommendedWindows: sortedWindows,
        caveatsAndScenarios: String(rawAnswer.caveatsAndScenarios || '').trim(),
      };

      res.json({
        answer: parsedAnswer,
        modelUsed: qaResult.modelUsed,
        providerUsed: providerOverride,
        elapsedMs: qaResult.elapsedMs,
        sourceProfile: modelProfile,
        matchedDomains: Array.from(new Set(loadedLedgers.map((l) => l.domainId))),
        ledgerFilesRead: loadedLedgers.map((l) => `${l.mdLord}>${l.adLord}/${l.fileName}`),
        ledgerBytesRead: loadedLedgers.reduce((acc, l) => acc + l.bytes, 0),
        triggersScannedCount: triggersToScan.length,
        totalLedgerTriggers: totalInFiles,
        routingSummary,
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Q&A query failed.' });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const mainServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Lifeline server listening on http://localhost:${PORT}`);
  });
  mainServer.requestTimeout = 0;
  mainServer.headersTimeout = 0;
  mainServer.timeout = 0;
  mainServer.keepAliveTimeout = 0;

  const sandboxPreviewPort = process.env.DEFAULT_APP_PORT
    ? Number(process.env.DEFAULT_APP_PORT)
    : null;
  if (
    sandboxPreviewPort &&
    Number.isFinite(sandboxPreviewPort) &&
    sandboxPreviewPort !== PORT
  ) {
    const previewServer = app.listen(sandboxPreviewPort, '0.0.0.0', () => {
      console.log(`Lifeline sandbox preview proxy listening on port ${sandboxPreviewPort}`);
    });
    previewServer.requestTimeout = 0;
    previewServer.headersTimeout = 0;
    previewServer.timeout = 0;
    previewServer.keepAliveTimeout = 0;
    previewServer.on('error', () => {
      // Ignore if sandbox preview port is not needed or already managed
    });
  }
}

startServer().catch((err) => {
  console.error('Failed to start Lifeline server:', err);
  process.exit(1);
});
