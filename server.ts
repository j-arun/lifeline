import 'dotenv/config';
import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import type {
  AdCacheArtifact,
  DomainId,
  EventTriggerEntry,
  MdCacheArtifact,
  ModelProfileId,
  PdDomainLedgerArtifact,
  TransitBundleMetadata,
} from './src/shared/lifeline.ts';
import { LIFELINE_DOMAINS } from './src/shared/lifeline.ts';
import {
  extractJsonObject,
  runProfileLlmJson,
  runQaLlm,
} from './server/llmClient.ts';
import { parseNatalV1Dump } from './server/natalParser.ts';
import {
  buildAdGenerationPrompt,
  buildAllPromptBlueprints,
  buildMdGenerationPrompt,
  buildPdLedgerPrompt,
  buildRuntimeQaPrompt,
  inferRelevantDomains,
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
  readTransitBundle,
  saveAdCache,
  saveMdCache,
  savePdDomainLedger,
  saveSettings,
  saveTransitBundle,
  validatePersonId,
  writeNatalDictionaryBundle,
} from './server/storage.ts';
import {
  extractPdTransitSlice,
  mergeTransitChunks,
  readSampleTransitDump,
  sliceDateRangeIntoChunks,
  stripMoonFromTransitDump,
} from './server/transitProcessor.ts';

const PORT = Number(process.env.APP_PORT || 7001);
const VALID_DOMAIN_IDS = new Set<DomainId>(LIFELINE_DOMAINS.map((d) => d.id));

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

function validateModelProfile(val: unknown): ModelProfileId {
  return val === 'anthropic' ? 'anthropic' : 'gemini';
}

function validateAgeBracket(ageFromRaw: unknown, ageToRaw: unknown) {
  const from = Number(ageFromRaw);
  const to = Number(ageToRaw);
  if (!Number.isFinite(from) || !Number.isFinite(to) || from < 0 || to < from || to > 120) {
    throw new Error('Enter a valid approximate Age Bracket (e.g., 48 to 52) for cache generation.');
  }
  return { from, to };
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
      res.json(caches);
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

  // Ingest Transit Dump (Sample / Raw Paste / Chunked <=12-month REST calls) + Strip Moon for AD/MD macro
  app.post('/api/profiles/:personId/transits/ingest', async (req, res) => {
    try {
      const bundle = loadProfileBundle(req.params.personId);
      const body = req.body || {};
      const mdLord = String(body.mdLord || 'Venus');
      const adLord = String(body.adLord || 'Saturn');
      const sourceMode: 'rest' | 'raw' | 'sample' =
        body.sourceMode === 'raw' ? 'raw' : body.sourceMode === 'sample' ? 'sample' : 'rest';

      const matchedMd = bundle.dashaMasterTree.mahadashas.find(
        (m) => m.mdLord.toLowerCase() === mdLord.toLowerCase()
      );
      const matchedAd = matchedMd?.ads.find(
        (a) => a.adLord.toLowerCase() === adLord.toLowerCase()
      );

      const fromDate = String(body.fromDate || matchedAd?.startDate || '2026-06-01');
      const toDate = String(body.toDate || matchedAd?.endDate || '2027-08-31');

      let rawMerged = '';
      let chunkCount = 1;

      if (sourceMode === 'sample') {
        rawMerged = readSampleTransitDump();
      } else if (sourceMode === 'raw') {
        rawMerged = String(body.rawTransitText || '').trim();
        if (!rawMerged) {
          res.status(400).json({ error: 'Paste plain-text Transit dump content to ingest.' });
          return;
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
            res.status(502).json({
              error: `Transit REST endpoint (${targetUrl.toString()}) points to port ${PORT}, which is running Lifeline itself. Point Settings to your external ephemeris REST host or use Sample Transit / Paste Raw.`,
            });
            return;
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
        res.status(422).json({
          error:
            'Transit input does not match expected Gochara transit dump format (missing [TRANSIT DUMP HEADER] or === MONTH blocks).',
        });
        return;
      }

      const stripped = stripMoonFromTransitDump(rawMerged);
      const adKey = makeAdKey(mdLord, adLord);
      const metadata: TransitBundleMetadata = {
        adKey,
        mdLord,
        adLord,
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

      res.json({ metadata });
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

      const adKey = makeAdKey(matchedMd.mdLord, matchedAd.adLord);
      const transitBundle = readTransitBundle(bundle.profile.personId, adKey);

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
        noMoonMacroTransit: transitBundle?.noMoonMacro,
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

  // Execute Layer 4/5: Per-Domain PD Event-Trigger Ledger across all PDs in the AD
  // Saves standalone JSON file per domain: caches/<profile>/ledgers/<adKey>/<domainId>.json
  app.post('/api/profiles/:personId/execute/pd-ledger', async (req, res) => {
    try {
      const bundle = loadProfileBundle(req.params.personId);
      const body = req.body || {};
      const modelProfile = validateModelProfile(body.modelProfile);
      const mdLord = String(body.mdLord || 'Venus');
      const adLord = String(body.adLord || 'Saturn');
      const domainId = String(body.domainId || 'career') as DomainId;
      const pdScope = body.pdScope === 'single' ? 'single' : 'all';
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

      const adKey = makeAdKey(matchedMd.mdLord, matchedAd.adLord);
      const transitBundle = readTransitBundle(bundle.profile.personId, adKey);
      if (!transitBundle) {
        res.status(400).json({
          error: `No Transit Bundle found for ${matchedMd.mdLord} > ${matchedAd.adLord}. Load Sample Transit or fetch chunked transits first.`,
        });
        return;
      }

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

      let pdsToRun = matchedAd.pds;
      if (pdScope === 'single' && targetPdIndex) {
        pdsToRun = matchedAd.pds.filter((p) => p.index === targetPdIndex);
      } else {
        const overlapPds = matchedAd.pds.filter((p) => {
          const slice = extractPdTransitSlice(
            transitBundle.rawMerged,
            p.startDate,
            p.endDate,
            true
          );
          return slice.overlappingMonths.length > 0;
        });
        if (overlapPds.length > 0) {
          pdsToRun = overlapPds;
        }
      }

      if (pdsToRun.length === 0) {
        res.status(400).json({
          error: 'No PD slices matched the selected scope or uploaded transit window.',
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

      if (pdScope === 'single' && existingLedger) {
        for (const p of existingLedger.pdsProcessed) processedMap.set(p.pdIndex, p);
        mergedTriggers = existingLedger.triggers.filter(
          (t) => !pdsToRun.some((p) => p.index === t.pdIndex)
        );
      }

      const adMacroNoMoonSummary = transitBundle.noMoonMacro.slice(0, 10000);
      let lastModelUsed = '';

      // Process PDs in small batches of 2 so single-domain execution remains fast and reliable
      for (let i = 0; i < pdsToRun.length; i += 2) {
        const batch = pdsToRun.slice(i, i + 2);
        const batchResults = await Promise.all(
          batch.map(async (pdNode) => {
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
          mergedTriggers.push(...normalizedTriggers);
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

      res.json({ ledger: savedLedger, pdsRunNow: pdsToRun.length });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Domain Event Ledger generation failed.',
      });
    }
  });

  // Downstream Runtime Q&A reading ONLY the relevant Per-Domain Event Ledger file(s)
  app.post('/api/profiles/:personId/qa', async (req, res) => {
    try {
      const bundle = loadProfileBundle(req.params.personId);
      const body = req.body || {};
      const modelProfile = validateModelProfile(body.modelProfile);
      const mdLord = String(body.mdLord || 'Venus');
      const adLord = String(body.adLord || 'Saturn');
      const question = String(body.question || '').trim();
      if (!question) {
        res.status(400).json({ error: 'Enter a question to query the Domain Ledger.' });
        return;
      }

      const domainFilter = String(body.domainFilter || 'auto');
      const targetDomains: DomainId[] =
        domainFilter !== 'auto' && VALID_DOMAIN_IDS.has(domainFilter as DomainId)
          ? [domainFilter as DomainId]
          : inferRelevantDomains(question);

      const loadedLedgers: PdDomainLedgerArtifact[] = [];
      for (const domId of targetDomains) {
        const dl = readPdDomainLedger(
          bundle.profile.personId,
          modelProfile,
          mdLord,
          adLord,
          domId
        );
        if (dl) loadedLedgers.push(dl);
      }

      if (loadedLedgers.length === 0) {
        res.status(404).json({
          error: `No ${modelProfile === 'anthropic' ? 'Anthropic Claude' : 'Gemini'} Domain Ledger file (${targetDomains.map((d) => `${d}.json`).join(', ')}) found for ${mdLord} > ${adLord}. Generate that Domain Ledger in Pipeline first.`,
        });
        return;
      }

      const adCache = readAdCache(bundle.profile.personId, modelProfile, mdLord, adLord);
      const settings = readSettings();
      const providerOverride =
        body.providerOverride === 'anthropic' ||
        body.providerOverride === 'private' ||
        body.providerOverride === 'gemini'
          ? body.providerOverride
          : settings.qaProvider;

      let triggersToScan = loadedLedgers.flatMap((l) => l.triggers);
      const totalInFiles = triggersToScan.length;
      if (triggersToScan.length > 160) {
        triggersToScan = triggersToScan.slice(0, 160);
      }

      const built = buildRuntimeQaPrompt({
        question,
        profileCode: bundle.profile.personId,
        modelProfileLabel: `${modelProfile === 'anthropic' ? 'Anthropic Claude' : 'Gemini'} (${loadedLedgers[0].modelUsed})`,
        adCache,
        domainLedgers: loadedLedgers,
        triggersToScan,
      });

      const qaResult = await runQaLlm({
        provider: providerOverride,
        systemInstruction: built.systemInstruction,
        userPrompt: built.userPrompt,
      });

      const parsedAnswer = extractJsonObject<{
        verdictSummary: string;
        supportedInAd: boolean;
        matchedDomainIds: string[];
        matchedScenarioIds: string[];
        recommendedWindows: Array<{
          pdLabel: string;
          dateWindow: string;
          corridorId: string;
          trigger: string;
          meaning: string;
        }>;
        caveatsAndScenarios: string;
      }>(qaResult.text);

      res.json({
        answer: parsedAnswer,
        modelUsed: qaResult.modelUsed,
        providerUsed: providerOverride,
        sourceProfile: modelProfile,
        matchedDomains: loadedLedgers.map((l) => l.domainId),
        ledgerFilesRead: loadedLedgers.map((l) => l.fileName),
        ledgerBytesRead: loadedLedgers.reduce((acc, l) => acc + l.bytes, 0),
        triggersScannedCount: triggersToScan.length,
        totalLedgerTriggers: totalInFiles,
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Lifeline server listening on http://localhost:${PORT}`);
  });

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
    previewServer.on('error', () => {
      // Ignore if sandbox preview port is not needed or already managed
    });
  }
}

startServer().catch((err) => {
  console.error('Failed to start Lifeline server:', err);
  process.exit(1);
});
