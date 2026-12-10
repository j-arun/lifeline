import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  Columns2,
  Copy,
  Eye,
  FileJson,
  FileUp,
  FolderOpen,
  Lock,
  Play,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import {
  getModelProfileLabel,
  LIFELINE_DOMAINS,
  type AdCacheArtifact,
  type DomainId,
  type MdCacheArtifact,
  type ModelProfileId,
  type PdDomainLedgerArtifact,
  type PromptBlueprintPreview,
  type TransitBundleMetadata,
} from '../shared/lifeline';
import type { LoadedProfileBundle } from './NatalAtlasView';

interface ProfileCachesSnapshot {
  transits: TransitBundleMetadata[];
  overlappingPdMap?: Record<string, number[]>;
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

interface PipelineLedgerViewProps {
  bundle: LoadedProfileBundle;
  activeProfile: ModelProfileId;
  onOpenQa: (mdLord: string, adLord: string, domainId?: DomainId) => void;
  onRefreshProfiles: () => void;
}

export const PipelineLedgerView: React.FC<PipelineLedgerViewProps> = ({
  bundle,
  activeProfile,
  onOpenQa,
  onRefreshProfiles,
}) => {
  const defaultMd = bundle.dashaMasterTree.mahadashas[3] || bundle.dashaMasterTree.mahadashas[0];
  const defaultAd = defaultMd?.ads[6] || defaultMd?.ads[0];

  const [compareMode, setCompareMode] = useState(false);

  const [mdLord, setMdLord] = useState(defaultMd?.mdLord || bundle.dashaMasterTree.mahadashas[0]?.mdLord || 'Venus');
  const [adLord, setAdLord] = useState(defaultAd?.adLord || defaultMd?.ads[0]?.adLord || 'Saturn');

  // Age brackets + prompts live inside MD & AD Cache generation
  const [mdAgeFrom, setMdAgeFrom] = useState('42');
  const [mdAgeTo, setMdAgeTo] = useState('62');
  const [mdCustomPrompt, setMdCustomPrompt] = useState('');

  const [adAgeFrom, setAdAgeFrom] = useState('48');
  const [adAgeTo, setAdAgeTo] = useState('52');
  const [adCustomPrompt, setAdCustomPrompt] = useState('');
  const [showAdPromptPreview, setShowAdPromptPreview] = useState(false);
  const [adPromptPreview, setAdPromptPreview] = useState<PromptBlueprintPreview | null>(null);
  const [loadingAdPromptPreview, setLoadingAdPromptPreview] = useState(false);

  // Background transit status (auto-triggered for AD/PD without any Step 2 button)
  const [transitStatus, setTransitStatus] = useState<'idle' | 'fetching' | 'ready' | 'error'>('idle');
  const [transitErrorMsg, setTransitErrorMsg] = useState<string | null>(null);
  const [showEmergencyRawTransit, setShowEmergencyRawTransit] = useState(false);
  const [rawTransitText, setRawTransitText] = useState('');

  // PD Cache -> PD-by-PD across all 7 Event Ledgers
  const [selectedPdIndex, setSelectedPdIndex] = useState<number>(defaultAd?.pds[0]?.index || 1);
  const [activeDomainId, setActiveDomainId] = useState<DomainId>('career');

  // Server cache snapshot
  const [caches, setCaches] = useState<ProfileCachesSnapshot | null>(null);
  const [loadingCaches, setLoadingCaches] = useState(false);
  const [busyStep, setBusyStep] = useState<'transit' | 'md' | 'ad' | 'pd' | null>(null);
  const [batchProgressText, setBatchProgressText] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Separate Ledgers Explorer: Created Caches Directory | MD Cache Ledger | AD Cache Ledger | PD Event Ledgers
  const [ledgerViewTab, setLedgerViewTab] = useState<'created' | 'md' | 'ad' | 'pd'>('md');
  const [rawJsonMode, setRawJsonMode] = useState(false);
  const [expandedCreatedJsonKey, setExpandedCreatedJsonKey] = useState<string | null>(null);
  const [copiedCacheKey, setCopiedCacheKey] = useState<string | null>(null);
  const [filterPd, setFilterPd] = useState<string>('all');
  const [filterPolarity, setFilterPolarity] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Consolidated Prompt & Manual Fallback state (MD, AD, PD)
  const [fallbackModalOpen, setFallbackModalOpen] = useState(false);
  const [fallbackLayer, setFallbackLayer] = useState<'MD' | 'AD' | 'PD'>('MD');
  const [fallbackDomainId, setFallbackDomainId] = useState<DomainId>('career');
  const [fallbackPdScope, setFallbackPdScope] = useState<'single' | 'all'>('single');
  const [fallbackPdIndex, setFallbackPdIndex] = useState<number>(defaultAd?.pds[0]?.index || 1);
  const [fallbackLoadingPrompt, setFallbackLoadingPrompt] = useState(false);
  const [fallbackPromptText, setFallbackPromptText] = useState('');
  const [fallbackPromptMeta, setFallbackPromptMeta] = useState<{
    targetLabel: string;
    charCount: number;
    estimatedTokens: number;
    alreadyLocked: boolean;
    difficultyNote?: string;
    transitInfo?: {
      included: boolean;
      moonIncluded: boolean;
      monthsCount?: number;
      noMoonBytes?: number;
    };
  } | null>(null);
  const [fallbackCopiedPrompt, setFallbackCopiedPrompt] = useState(false);
  const [fallbackSourceLabel, setFallbackSourceLabel] = useState('ChatGPT');
  const [fallbackPastedOutput, setFallbackPastedOutput] = useState('');
  const [fallbackImporting, setFallbackImporting] = useState(false);
  const [fallbackError, setFallbackError] = useState<string | null>(null);
  const [fallbackVerification, setFallbackVerification] = useState<{
    ok: boolean;
    layer: 'MD' | 'AD' | 'PD';
    filePath: string;
    summaryText: string;
    warnings: string[];
    bytes: number;
  } | null>(null);
  const fallbackFileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedMdObj = useMemo(
    () =>
      bundle.dashaMasterTree.mahadashas.find((m) => m.mdLord === mdLord) ||
      bundle.dashaMasterTree.mahadashas[0],
    [bundle.dashaMasterTree, mdLord]
  );

  const selectedAdObj = useMemo(
    () => selectedMdObj?.ads.find((a) => a.adLord === adLord) || selectedMdObj?.ads[0],
    [selectedMdObj, adLord]
  );

  const loadCaches = useCallback(async () => {
    setLoadingCaches(true);
    try {
      const res = await fetch(
        `/api/profiles/${encodeURIComponent(bundle.profile.personId)}/caches`
      );
      const data = await res.json();
      if (res.ok) {
        setCaches(data as ProfileCachesSnapshot);
      }
    } finally {
      setLoadingCaches(false);
    }
  }, [bundle.profile.personId]);

  useEffect(() => {
    loadCaches();
  }, [loadCaches]);

  const activeBucket = caches?.[activeProfile];
  const geminiBucket = caches?.gemini;
  const anthropicBucket = caches?.anthropic;

  const findMd = useCallback(
    (b: ProfileCachesSnapshot['gemini'] | undefined, targetMd = mdLord) =>
      b?.mdCaches.find((m) => m.mdLord.toLowerCase() === targetMd.toLowerCase()) || null,
    [mdLord]
  );
  const findAd = useCallback(
    (b: ProfileCachesSnapshot['gemini'] | undefined, targetMd = mdLord, targetAd = adLord) =>
      b?.adCaches.find(
        (a) =>
          a.mdLord.toLowerCase() === targetMd.toLowerCase() &&
          a.adLord.toLowerCase() === targetAd.toLowerCase()
      ) || null,
    [mdLord, adLord]
  );
  const findDomainLedger = useCallback(
    (b: ProfileCachesSnapshot['gemini'] | undefined, domId: DomainId): PdDomainLedgerArtifact | null =>
      b?.domainLedgers.find(
        (l) =>
          l.mdLord.toLowerCase() === mdLord.toLowerCase() &&
          l.adLord.toLowerCase() === adLord.toLowerCase() &&
          l.domainId === domId
      ) || null,
    [mdLord, adLord]
  );

  const currentMdCache = findMd(activeBucket);
  const currentAdCache = findAd(activeBucket);
  const currentDomainLedger = findDomainLedger(activeBucket, activeDomainId);

  const adDomainLedgerCount = useMemo(() => {
    return LIFELINE_DOMAINS.filter((d) => Boolean(findDomainLedger(activeBucket, d.id))).length;
  }, [activeBucket, findDomainLedger]);

  const totalCreatedMdAdCount = useMemo(() => {
    if (!caches) return 0;
    return (
      caches.gemini.mdCaches.length +
      caches.gemini.adCaches.length +
      caches.anthropic.mdCaches.length +
      caches.anthropic.adCaches.length
    );
  }, [caches]);

  function handleCopyCacheJson(key: string, payload: unknown) {
    navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
    setCopiedCacheKey(key);
    setTimeout(() => setCopiedCacheKey((prev) => (prev === key ? null : prev)), 1800);
  }

  const adKey = `${mdLord.toLowerCase().replace(/[^a-z0-9]/g, '')}_${adLord
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')}`;
  const currentTransit = caches?.transits.find((t) => t.adKey === adKey) || null;
  const profileLabel = getModelProfileLabel(activeProfile);
  const canGeneratePdLedgers = Boolean(currentMdCache && currentAdCache);

  const selectedPdObj = useMemo(
    () =>
      selectedAdObj?.pds.find((p) => p.index === selectedPdIndex) || selectedAdObj?.pds[0],
    [selectedAdObj, selectedPdIndex]
  );

  const expectedPdIndicesForAd = useMemo(() => {
    const fromMap = caches?.overlappingPdMap?.[adKey];
    if (fromMap && fromMap.length > 0) return fromMap;
    return (selectedAdObj?.pds || []).map((p) => p.index);
  }, [caches, adKey, selectedAdObj]);

  const isSinglePdLockedInDomain = useCallback(
    (domId: DomainId, pdIdx: number) => {
      const saved = findDomainLedger(activeBucket, domId);
      if (!saved) return false;
      return saved.pdsProcessed.some((p) => p.pdIndex === pdIdx);
    },
    [activeBucket, findDomainLedger]
  );

  const isDomainLocked = useCallback(
    (domId: DomainId) => {
      const saved = findDomainLedger(activeBucket, domId);
      if (!saved || saved.pdsProcessed.length === 0) return false;
      const processedSet = new Set(saved.pdsProcessed.map((p) => p.pdIndex));
      if (expectedPdIndicesForAd.length === 0) return true;
      return expectedPdIndicesForAd.every((idx) => processedSet.has(idx));
    },
    [activeBucket, expectedPdIndicesForAd, findDomainLedger]
  );

  const selectedPdCompletedDomainCount = useMemo(
    () => LIFELINE_DOMAINS.filter((d) => isSinglePdLockedInDomain(d.id, selectedPdIndex)).length,
    [isSinglePdLockedInDomain, selectedPdIndex]
  );
  const allDomainsSinglePdLocked =
    selectedPdCompletedDomainCount === LIFELINE_DOMAINS.length;
  const lockedDomainCount = useMemo(
    () => LIFELINE_DOMAINS.filter((d) => isDomainLocked(d.id)).length,
    [isDomainLocked]
  );
  const allSevenDomainsLocked = lockedDomainCount === LIFELINE_DOMAINS.length;
  const modalTargetLocked =
    (fallbackLayer === 'MD' && Boolean(currentMdCache)) ||
    (fallbackLayer === 'AD' && Boolean(currentAdCache)) ||
    (fallbackLayer === 'PD' &&
      (fallbackPdScope === 'all'
        ? isDomainLocked(fallbackDomainId)
        : isSinglePdLockedInDomain(fallbackDomainId, fallbackPdIndex)));

  // Silent background non-moon + full-moon transit ensure whenever AD selection changes
  useEffect(() => {
    if (!caches) return;
    if (currentTransit) {
      setTransitStatus('ready');
      setTransitErrorMsg(null);
      return;
    }

    let cancelled = false;
    async function ensureBackground() {
      setTransitStatus('fetching');
      setTransitErrorMsg(null);
      try {
        const res = await fetch(
          `/api/profiles/${encodeURIComponent(bundle.profile.personId)}/transits/ensure`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mdLord, adLord }),
          }
        );
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Background transit fetch failed.');
        }
        if (!cancelled) {
          setTransitStatus('ready');
          await loadCaches();
        }
      } catch (err) {
        if (!cancelled) {
          setTransitStatus('error');
          setTransitErrorMsg(
            err instanceof Error ? err.message : 'Background transit fetch unavailable.'
          );
        }
      }
    }

    ensureBackground();
    return () => {
      cancelled = true;
    };
  }, [bundle.profile.personId, caches, currentTransit, mdLord, adLord, loadCaches]);

  function handleSelectMd(nextMdLord: string) {
    const nextMd = bundle.dashaMasterTree.mahadashas.find((m) => m.mdLord === nextMdLord);
    setMdLord(nextMdLord);
    if (nextMd?.ads[0]) {
      setAdLord(nextMd.ads[0].adLord);
      if (nextMd.ads[0].pds[0]) {
        setSelectedPdIndex(nextMd.ads[0].pds[0].index);
        setFallbackPdIndex(nextMd.ads[0].pds[0].index);
      }
    }
  }

  function handleSelectAd(nextAdLord: string) {
    const nextAd = selectedMdObj?.ads.find((a) => a.adLord === nextAdLord);
    setAdLord(nextAdLord);
    if (nextAd?.pds[0]) {
      setSelectedPdIndex(nextAd.pds[0].index);
      setFallbackPdIndex(nextAd.pds[0].index);
    }
  }

  async function handleToggleAdPromptPreview() {
    if (showAdPromptPreview) {
      setShowAdPromptPreview(false);
      return;
    }
    setLoadingAdPromptPreview(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/profiles/${encodeURIComponent(bundle.profile.personId)}/prompts/preview`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mdLord,
            adLord,
            pdLord: selectedAdObj?.pds[0]?.pdLord || 'Mercury',
            ageFrom: Number(adAgeFrom),
            ageTo: Number(adAgeTo),
            customAdPrompt: adCustomPrompt,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to preview AD prompt.');
      const adBp = (data.blueprints as PromptBlueprintPreview[]).find((b) => b.layer === 'AD') || null;
      setAdPromptPreview(adBp);
      setShowAdPromptPreview(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to preview AD prompt.');
    } finally {
      setLoadingAdPromptPreview(false);
    }
  }

  async function handleSaveEmergencyRawTransit() {
    setBusyStep('transit');
    setError(null);
    try {
      const res = await fetch(
        `/api/profiles/${encodeURIComponent(bundle.profile.personId)}/transits/ensure`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mdLord,
            adLord,
            rawTransitText,
            forceRefresh: true,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to save pasted transit dump.');
      await loadCaches();
      setTransitStatus('ready');
      setTransitErrorMsg(null);
      setShowEmergencyRawTransit(false);
      setRawTransitText('');
      setStatusMessage(
        `Non-Moon transit bundle saved for ${mdLord} > ${adLord} (${data.metadata.monthsFound.length} months).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save transit dump.');
    } finally {
      setBusyStep(null);
    }
  }

  const fetchFallbackPrompt = useCallback(
    async (opts: {
      layer: 'MD' | 'AD' | 'PD';
      domainId: DomainId;
      pdScope: 'single' | 'all';
      pdIndex: number;
    }) => {
      setFallbackLoadingPrompt(true);
      setFallbackError(null);
      setFallbackPromptText('');
      setFallbackPromptMeta(null);
      try {
        const res = await fetch(
          `/api/profiles/${encodeURIComponent(bundle.profile.personId)}/fallback/prompt`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              layer: opts.layer,
              modelProfile: activeProfile,
              mdLord,
              adLord,
              ageFrom: opts.layer === 'MD' ? Number(mdAgeFrom) : Number(adAgeFrom),
              ageTo: opts.layer === 'MD' ? Number(mdAgeTo) : Number(adAgeTo),
              customPrompt:
                opts.layer === 'MD'
                  ? mdCustomPrompt.trim() || undefined
                  : opts.layer === 'AD'
                    ? adCustomPrompt.trim() || undefined
                    : undefined,
              domainId: opts.domainId,
              pdScope: opts.pdScope,
              pdIndex: opts.pdIndex,
            }),
          }
        );
        const data = await res.json();
        if (!res.ok) {
          if (res.status === 409 || data.alreadyLocked) {
            setFallbackPromptMeta({
              targetLabel: `${opts.layer} Cache Locked`,
              charCount: 0,
              estimatedTokens: 0,
              alreadyLocked: true,
            });
          }
          throw new Error(data.error || 'Failed to build consolidated prompt.');
        }
        setFallbackPromptText(data.consolidatedPrompt || '');
        setFallbackPromptMeta({
          targetLabel: data.targetLabel,
          charCount: data.charCount,
          estimatedTokens: data.estimatedTokens,
          alreadyLocked: Boolean(data.alreadyLocked),
          difficultyNote: data.difficultyNote,
          transitInfo: data.transitInfo,
        });
        await loadCaches();
      } catch (err) {
        setFallbackError(
          err instanceof Error ? err.message : 'Failed to build consolidated prompt.'
        );
      } finally {
        setFallbackLoadingPrompt(false);
      }
    },
    [
      bundle.profile.personId,
      activeProfile,
      mdLord,
      adLord,
      mdAgeFrom,
      mdAgeTo,
      adAgeFrom,
      adAgeTo,
      mdCustomPrompt,
      adCustomPrompt,
      loadCaches,
    ]
  );

  function openFallbackModal(
    layer: 'MD' | 'AD' | 'PD',
    domainOverride?: DomainId
  ) {
    if (layer === 'MD' && currentMdCache) {
      setError(
        `MD Cache for ${mdLord} has already been created on ${profileLabel} and is locked.`
      );
      return;
    }
    if (layer === 'AD' && currentAdCache) {
      setError(
        `AD Cache for ${mdLord} > ${adLord} has already been created on ${profileLabel} and is locked.`
      );
      return;
    }
    if (layer === 'PD') {
      if (domainOverride && isSinglePdLockedInDomain(domainOverride, selectedPdIndex)) {
        setError(
          `PD #${selectedPdIndex} (${selectedPdObj?.pdLord || ''}) inside "${domainOverride}.json" has already been created on ${profileLabel} and is locked.`
        );
        return;
      }
      if (!domainOverride && allDomainsSinglePdLocked) {
        setError(
          `All 7 PD Event Ledgers already contain PD #${selectedPdIndex} (${selectedPdObj?.pdLord || ''}) on ${profileLabel} and are locked. Select the next PD to continue.`
        );
        return;
      }
    }

    const dom =
      domainOverride ||
      (layer === 'PD'
        ? LIFELINE_DOMAINS.find((d) => !isSinglePdLockedInDomain(d.id, selectedPdIndex))?.id ||
          activeDomainId
        : activeDomainId);
    const targetPdIdx = selectedPdIndex || selectedAdObj?.pds[0]?.index || 1;
    setFallbackLayer(layer);
    setFallbackDomainId(dom);
    setFallbackPdScope('single');
    setFallbackPdIndex(targetPdIdx);
    setFallbackPastedOutput('');
    setFallbackError(null);
    setFallbackVerification(null);
    setFallbackCopiedPrompt(false);
    setFallbackModalOpen(true);
    fetchFallbackPrompt({
      layer,
      domainId: dom,
      pdScope: 'single',
      pdIndex: targetPdIdx,
    });
  }

  async function handleImportFallbackOutput() {
    setFallbackImporting(true);
    setFallbackError(null);
    setFallbackVerification(null);
    try {
      const res = await fetch(
        `/api/profiles/${encodeURIComponent(bundle.profile.personId)}/fallback/import`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            layer: fallbackLayer,
            modelProfile: activeProfile,
            mdLord,
            adLord,
            ageFrom: fallbackLayer === 'MD' ? Number(mdAgeFrom) : Number(adAgeFrom),
            ageTo: fallbackLayer === 'MD' ? Number(mdAgeTo) : Number(adAgeTo),
            domainId: fallbackDomainId,
            pdScope: fallbackLayer === 'PD' ? fallbackPdScope : undefined,
            pdIndex: fallbackPdIndex,
            rawOutput: fallbackPastedOutput,
            externalSourceLabel: fallbackSourceLabel,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Fallback cache creation failed.');
      setFallbackVerification(data.verification);
      if (fallbackLayer === 'PD') {
        setActiveDomainId(fallbackDomainId);
      }
      setFallbackPromptMeta((prev) => (prev ? { ...prev, alreadyLocked: true } : prev));
      await loadCaches();
      onRefreshProfiles();
      setStatusMessage(data.verification.summaryText);
    } catch (err) {
      setFallbackError(
        err instanceof Error ? err.message : 'Manual fallback import failed.'
      );
    } finally {
      setFallbackImporting(false);
    }
  }

  function handleFallbackFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setFallbackPastedOutput(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  async function handleRunMd() {
    if (currentMdCache) {
      setError(
        `MD Cache for ${mdLord} has already been created on ${profileLabel} and cannot be recreated.`
      );
      return;
    }
    setBusyStep('md');
    setError(null);
    setStatusMessage(null);
    try {
      const res = await fetch(
        `/api/profiles/${encodeURIComponent(bundle.profile.personId)}/execute/md`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            modelProfile: activeProfile,
            mdLord,
            ageFrom: Number(mdAgeFrom),
            ageTo: Number(mdAgeTo),
            customPrompt: mdCustomPrompt.trim() || undefined,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'MD Cache execution failed.');
      await loadCaches();
      onRefreshProfiles();
      setLedgerViewTab('md');
      setStatusMessage(
        `One-time ${profileLabel} MD Cache created & locked for ${mdLord} (${data.artifact.modelUsed}).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'MD Cache generation failed.');
    } finally {
      setBusyStep(null);
    }
  }

  async function handleRunAd() {
    if (!currentMdCache) {
      setError(`Create the one-time MD Cache for ${mdLord} first before firing its AD Cache.`);
      return;
    }
    if (currentAdCache) {
      setError(
        `AD Cache for ${mdLord} > ${adLord} has already been created on ${profileLabel} and cannot be recreated.`
      );
      return;
    }
    setBusyStep('ad');
    setError(null);
    setStatusMessage(null);
    try {
      const res = await fetch(
        `/api/profiles/${encodeURIComponent(bundle.profile.personId)}/execute/ad`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            modelProfile: activeProfile,
            mdLord,
            adLord,
            ageFrom: Number(adAgeFrom),
            ageTo: Number(adAgeTo),
            customPrompt: adCustomPrompt.trim() || undefined,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AD Cache execution failed.');
      await loadCaches();
      onRefreshProfiles();
      setLedgerViewTab('ad');
      setStatusMessage(
        `One-time ${profileLabel} AD Cache created & locked for ${mdLord} > ${adLord} (${data.artifact.modelUsed}).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AD Cache generation failed.');
    } finally {
      setBusyStep(null);
    }
  }

  async function handleRunSingleDomainLedger(domainId: DomainId) {
    if (!currentMdCache || !currentAdCache) {
      setError(
        `Create both the one-time MD Cache (${mdLord}) and AD Cache (${mdLord} > ${adLord}) before generating PD Event Ledgers.`
      );
      return;
    }
    if (isSinglePdLockedInDomain(domainId, selectedPdIndex)) {
      setError(
        `PD #${selectedPdIndex} (${selectedPdObj?.pdLord || ''}) inside "${domainId}.json" has already been created on ${profileLabel} and is locked.`
      );
      return;
    }
    setBusyStep('pd');
    setBatchProgressText(null);
    setError(null);
    setStatusMessage(null);
    try {
      const res = await fetch(
        `/api/profiles/${encodeURIComponent(bundle.profile.personId)}/execute/pd-ledger`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            modelProfile: activeProfile,
            mdLord,
            adLord,
            domainId,
            pdScope: 'single',
            pdIndex: selectedPdIndex,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Failed to generate ${domainId}.json.`);
      await loadCaches();
      onRefreshProfiles();
      setActiveDomainId(domainId);
      setLedgerViewTab('pd');
      setStatusMessage(
        `${profileLabel} appended PD #${selectedPdIndex} (${selectedPdObj?.pdLord || ''}) into "${data.ledger.fileName}" (${data.ledger.totalTriggers} total events, Moon included).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Domain ledger execution failed.');
    } finally {
      setBusyStep(null);
    }
  }

  async function handleRunAllSevenDomains() {
    if (!currentMdCache || !currentAdCache) {
      setError(
        `Create both the one-time MD Cache (${mdLord}) and AD Cache (${mdLord} > ${adLord}) before generating PD Event Ledgers.`
      );
      return;
    }
    const domainsToRun = LIFELINE_DOMAINS.filter(
      (d) => !isSinglePdLockedInDomain(d.id, selectedPdIndex)
    );
    if (domainsToRun.length === 0) {
      setError(
        `All 7 PD Event Ledgers already contain PD #${selectedPdIndex} (${selectedPdObj?.pdLord || ''}) on ${profileLabel} and are locked.`
      );
      return;
    }
    setBusyStep('pd');
    setError(null);
    setStatusMessage(null);
    let completed = 0;

    try {
      for (let i = 0; i < domainsToRun.length; i++) {
        const dom = domainsToRun[i];
        setBatchProgressText(
          `PD #${selectedPdIndex} (${selectedPdObj?.pdLord || ''}) updating ${i + 1}/${domainsToRun.length}: ${dom.name} (${dom.id}.json) via ${profileLabel} (Moon Included)...`
        );
        const res = await fetch(
          `/api/profiles/${encodeURIComponent(bundle.profile.personId)}/execute/pd-ledger`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              modelProfile: activeProfile,
              mdLord,
              adLord,
              domainId: dom.id,
              pdScope: 'single',
              pdIndex: selectedPdIndex,
            }),
          }
        );
        const data = await res.json();
        if (!res.ok) {
          throw new Error(
            data.error || `Stopped at ${dom.id}.json (${i + 1}/${domainsToRun.length}).`
          );
        }
        completed++;
        await loadCaches();
      }
      onRefreshProfiles();
      setLedgerViewTab('pd');
      setStatusMessage(
        `All 7 Event Ledgers updated & locked for PD #${selectedPdIndex} (${selectedPdObj?.pdLord || ''}) under ${profileLabel} (Moon included).`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message} (${completed}/${domainsToRun.length} completed before stop.)`
          : 'Batch domain ledger generation failed.'
      );
    } finally {
      setBusyStep(null);
      setBatchProgressText(null);
    }
  }

  const filteredTriggers = useMemo(() => {
    if (!currentDomainLedger) return [];
    const q = searchQuery.trim().toLowerCase();
    return currentDomainLedger.triggers.filter((t) => {
      if (filterPd !== 'all' && String(t.pdIndex) !== filterPd) return false;
      if (filterPolarity !== 'all' && t.polarity !== filterPolarity) return false;
      if (
        q &&
        !`${t.eventDescription} ${t.primaryTrigger} ${t.corridorId} ${t.scenarioId} ${t.pdLord}`
          .toLowerCase()
          .includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [currentDomainLedger, filterPd, filterPolarity, searchQuery]);

  return (
    <div className="mx-auto max-w-[1280px] px-6 py-8 space-y-8">
      {/* Top Workbench Header — Locked to Logged-In Profile */}
      <div className="border-b border-[#E5DFD3] pb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium tracking-widest uppercase text-[#9A3412]">
            {bundle.profile.personId} · Logged-In Profile: {profileLabel}
          </p>
          <h1 className="font-serif text-3xl font-semibold text-[#1C1917]">
            MD Cache, AD Cache &amp; PD Event Ledgers
          </h1>
          <p className="text-sm text-[#57534E] max-w-2xl">
            MD Cache and AD Cache always exclude Moon transits; PD Cache always includes Moon transits
            to generate the 7 standalone Event Ledgers. Create your one-time MD Cache and AD Cache
            first before firing PD Event Ledgers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              setCompareMode(false);
              setLedgerViewTab('created');
            }}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              !compareMode && ledgerViewTab === 'created'
                ? 'border-[#1C1917] bg-[#1C1917] text-[#FBF9F5]'
                : 'border-[#D6CEBE] bg-[#FBF9F5] text-[#1C1917] hover:bg-[#EBE5D8]'
            }`}
          >
            <FolderOpen className="w-3.5 h-3.5" />
            Created Caches ({totalCreatedMdAdCount})
          </button>

          <button
            type="button"
            onClick={() => setCompareMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              compareMode
                ? 'border-[#1E3A8A] bg-[#1E3A8A] text-[#FBF9F5]'
                : 'border-[#D6CEBE] bg-[#FBF9F5] text-[#1C1917] hover:bg-[#EBE5D8]'
            }`}
          >
            <Columns2 className="w-3.5 h-3.5" />
            {compareMode ? 'Comparing Saved Caches' : 'Compare Saved Caches'}
          </button>

          {adDomainLedgerCount > 0 && (
            <button
              type="button"
              onClick={() => onOpenQa(mdLord, adLord, activeDomainId)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#9A3412] px-4 py-2 text-xs font-medium text-[#FBF9F5] hover:bg-[#7C2D12] transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Query Event Ledgers in Q&amp;A
            </button>
          )}
        </div>
      </div>

      {/* Active Target Summary Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4 border border-[#E5DFD3] bg-[#F3EFE6]/50 rounded-lg px-5 py-3 text-xs">
        <div className="font-mono text-[#1C1917]">
          Active Selection: <strong className="text-[#9A3412]">{mdLord} MD</strong> &gt;{' '}
          <strong className="text-[#1E3A8A]">{adLord} AD</strong>{' '}
          <span className="text-[#57534E]">
            ({selectedAdObj?.startDate}..{selectedAdObj?.endDate})
          </span>
        </div>
        <div className="font-mono tabular-nums text-[#57534E]">
          {profileLabel}:{' '}
          <span className="text-[#1C1917]">
            MD {currentMdCache ? 'Locked ✓' : 'Open'} (No-Moon) · AD{' '}
            {currentAdCache ? 'Locked ✓' : 'Open'} (No-Moon) · PD #{selectedPdIndex}{' '}
            {selectedPdObj?.pdLord || ''}: {selectedPdCompletedDomainCount}/7
            {allDomainsSinglePdLocked ? ' Locked ✓' : ''} (Moon ✓)
          </span>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-[#9A3412]/30 bg-[#9A3412]/5 px-4 py-3 text-xs text-[#9A3412]">
          {error}
        </div>
      )}
      {batchProgressText && (
        <div className="rounded-md border border-[#1E3A8A]/30 bg-[#1E3A8A]/5 px-4 py-3 text-xs text-[#1E3A8A] font-medium">
          {batchProgressText}
        </div>
      )}
      {statusMessage && (
        <div className="rounded-md border border-[#14532D]/30 bg-[#14532D]/5 px-4 py-3 text-xs text-[#14532D]">
          {statusMessage}
        </div>
      )}

      {/* Steps 1 & 2: One-Time MD Cache + One-Time AD Cache (Background Non-Moon Transits) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Step 1: One-Time MD Cache with MD Dropdown + Age + Fallback */}
        <section className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#9A3412]">
                  Step 1 · One-Time MD Cache
                </span>
                <h2 className="font-serif text-lg font-semibold text-[#1C1917]">
                  Select MD &amp; Age Bracket
                </h2>
              </div>
              <span className="font-mono text-xs text-[#57534E]">
                {currentMdCache ? 'Locked ✓' : 'One-Time'}
              </span>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                Mahadasha (MD) to Create
              </label>
              <select
                value={mdLord}
                onChange={(e) => handleSelectMd(e.target.value)}
                className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-xs font-medium text-[#1C1917]"
              >
                {bundle.dashaMasterTree.mahadashas.map((m) => {
                  const isCached = Boolean(findMd(activeBucket, m.mdLord));
                  return (
                    <option key={m.index} value={m.mdLord}>
                      MD #{m.index}: {m.mdLord} ({m.startDate}..{m.endDate})
                      {isCached ? ' — Created ✓' : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                  MD Age From
                </label>
                <input
                  type="number"
                  min={0}
                  max={115}
                  disabled={Boolean(currentMdCache)}
                  value={mdAgeFrom}
                  onChange={(e) => setMdAgeFrom(e.target.value)}
                  className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-1.5 font-mono text-xs tabular-nums disabled:opacity-60"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                  MD Age To
                </label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  disabled={Boolean(currentMdCache)}
                  value={mdAgeTo}
                  onChange={(e) => setMdAgeTo(e.target.value)}
                  className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-1.5 font-mono text-xs tabular-nums disabled:opacity-60"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                Optional MD Prompt Focus
              </label>
              <textarea
                rows={2}
                disabled={Boolean(currentMdCache)}
                value={mdCustomPrompt}
                onChange={(e) => setMdCustomPrompt(e.target.value)}
                placeholder="Optional instructions for MD natal promise weighting..."
                className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] p-2 text-xs text-[#1C1917] disabled:opacity-60"
              />
            </div>

            <p className="font-mono text-[11px] text-[#57534E]">
              Policy: Pure Natal + Age Bracket · Moon transits always excluded.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busyStep !== null || Boolean(currentMdCache)}
              onClick={handleRunMd}
              className={`flex-1 min-w-[190px] inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                currentMdCache
                  ? 'border border-[#14532D]/30 bg-[#14532D]/10 text-[#14532D] cursor-not-allowed'
                  : 'bg-[#1C1917] text-[#FBF9F5] hover:bg-[#1C1917]/85 disabled:opacity-60'
              }`}
            >
              {currentMdCache ? (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  {mdLord} MD Cache Created (Locked)
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  {busyStep === 'md'
                    ? `Creating ${mdLord} MD Cache...`
                    : `Create MD Cache (${mdLord} · ${profileLabel})`}
                </>
              )}
            </button>

            <button
              type="button"
              disabled={busyStep !== null || Boolean(currentMdCache)}
              onClick={() => openFallbackModal('MD')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                currentMdCache
                  ? 'border-[#14532D]/30 bg-[#14532D]/10 text-[#14532D] cursor-not-allowed opacity-75'
                  : 'border-[#D6CEBE] bg-[#FBF9F5] text-[#1E3A8A] hover:bg-[#EBE5D8] disabled:opacity-50 disabled:cursor-not-allowed'
              }`}
            >
              {currentMdCache ? (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  MD Fallback Locked
                </>
              ) : (
                <>
                  <Terminal className="w-3.5 h-3.5" />
                  Consolidated Prompt / Fallback
                </>
              )}
            </button>
          </div>
        </section>

        {/* Step 2: One-Time AD Cache with AD Dropdown + Age + AD Prompt + Background Non-Moon Transits */}
        <section className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-4">
            <div className="flex items-baseline justify-between gap-2">
              <div>
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#9A3412]">
                  Step 2 · One-Time AD Cache
                </span>
                <h2 className="font-serif text-lg font-semibold text-[#1C1917]">
                  Select AD, Age &amp; Prompt
                </h2>
              </div>
              <span className="font-mono text-xs text-[#57534E]">
                {currentAdCache ? 'Locked ✓' : 'One-Time'}
              </span>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                Antardasha (AD) to Fire ({mdLord} MD)
              </label>
              <select
                value={adLord}
                onChange={(e) => handleSelectAd(e.target.value)}
                className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-xs font-medium text-[#1C1917]"
              >
                {(selectedMdObj?.ads || []).map((a) => {
                  const isCached = Boolean(findAd(activeBucket, mdLord, a.adLord));
                  return (
                    <option key={a.code} value={a.adLord}>
                      AD #{a.code}: {a.adLord} ({a.startDate}..{a.endDate})
                      {isCached ? ' — Created ✓' : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                  AD Age From
                </label>
                <input
                  type="number"
                  min={0}
                  max={115}
                  disabled={Boolean(currentAdCache)}
                  value={adAgeFrom}
                  onChange={(e) => setAdAgeFrom(e.target.value)}
                  className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-1.5 font-mono text-xs tabular-nums disabled:opacity-60"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                  AD Age To
                </label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  disabled={Boolean(currentAdCache)}
                  value={adAgeTo}
                  onChange={(e) => setAdAgeTo(e.target.value)}
                  className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-1.5 font-mono text-xs tabular-nums disabled:opacity-60"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                  AD Prompt Instruction
                </label>
                <button
                  type="button"
                  onClick={handleToggleAdPromptPreview}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1E3A8A] hover:underline"
                >
                  <Eye className="w-3 h-3" />
                  {loadingAdPromptPreview
                    ? 'Loading...'
                    : showAdPromptPreview
                      ? 'Hide Full Prompt'
                      : 'Preview AD Prompt'}
                </button>
              </div>
              <textarea
                rows={2}
                disabled={Boolean(currentAdCache)}
                value={adCustomPrompt}
                onChange={(e) => setAdCustomPrompt(e.target.value)}
                placeholder={`Enter AD focus/prompt for ${mdLord} > ${adLord} (e.g., evaluate job restart vs. business)...`}
                className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] p-2 text-xs text-[#1C1917] disabled:opacity-60"
              />
            </div>

            {showAdPromptPreview && adPromptPreview && (
              <div className="rounded border border-[#D6CEBE] bg-[#F3EFE6]/70 p-2.5 space-y-1">
                <div className="font-mono text-[10px] font-semibold text-[#9A3412]">
                  {adPromptPreview.targetWindowLabel} · ~
                  {adPromptPreview.metrics.estimatedTokens.toLocaleString()} tokens (Moon Excluded)
                </div>
                <pre className="max-h-36 overflow-auto font-mono text-[10px] leading-relaxed text-[#1C1917] whitespace-pre-wrap">
                  {adPromptPreview.systemInstruction}
                  {'\n\n'}
                  {adPromptPreview.userPrompt.slice(0, 1400)}...
                </pre>
              </div>
            )}

            <div className="space-y-1.5 font-mono text-[11px] text-[#57534E]">
              <div>
                Policy: Moon transits always excluded · Background non-Moon transits:{' '}
                {currentTransit ? (
                  <span className="text-[#14532D] font-semibold">
                    Ready ({currentTransit.monthsFound.length} mo ·{' '}
                    {currentTransit.compressionRatioPercent}% Moon stripped)
                  </span>
                ) : transitStatus === 'fetching' ? (
                  <span className="text-[#1E3A8A]">Fetching automatically...</span>
                ) : transitStatus === 'error' ? (
                  <span className="text-[#9A3412]">
                    Auto-fetch failed ({transitErrorMsg})
                  </span>
                ) : (
                  <span>Auto-loaded in background</span>
                )}
              </div>
              {transitStatus === 'error' && !currentTransit && (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowEmergencyRawTransit((v) => !v)}
                    className="text-[#1E3A8A] underline hover:text-[#1C1917]"
                  >
                    {showEmergencyRawTransit
                      ? 'Hide raw transit fallback paste'
                      : 'Or paste raw Gochara transit dump if REST host is offline'}
                  </button>
                  {showEmergencyRawTransit && (
                    <div className="mt-2 space-y-2">
                      <textarea
                        rows={3}
                        value={rawTransitText}
                        onChange={(e) => setRawTransitText(e.target.value)}
                        placeholder="Paste raw Gochara transit dump..."
                        className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] p-2 font-mono text-xs text-[#1C1917]"
                      />
                      <button
                        type="button"
                        disabled={busyStep === 'transit' || !rawTransitText.trim()}
                        onClick={handleSaveEmergencyRawTransit}
                        className="rounded border border-[#1E3A8A] bg-[#1E3A8A] px-3 py-1.5 text-xs font-medium text-[#FBF9F5] disabled:opacity-50"
                      >
                        {busyStep === 'transit' ? 'Saving...' : 'Save Transit Dump'}
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busyStep !== null || !currentMdCache || Boolean(currentAdCache)}
              onClick={handleRunAd}
              className={`flex-1 min-w-[190px] inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                currentAdCache
                  ? 'border border-[#14532D]/30 bg-[#14532D]/10 text-[#14532D] cursor-not-allowed'
                  : !currentMdCache
                    ? 'border border-[#D6CEBE] bg-[#EBE5D8] text-[#57534E] cursor-not-allowed'
                    : 'bg-[#1C1917] text-[#FBF9F5] hover:bg-[#1C1917]/85 disabled:opacity-60'
              }`}
            >
              {currentAdCache ? (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  {adLord} AD Cache Created (Locked)
                </>
              ) : !currentMdCache ? (
                `Create ${mdLord} MD Cache First`
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  {busyStep === 'ad'
                    ? `Firing ${adLord} AD Cache...`
                    : `Fire AD Cache (${mdLord} > ${adLord})`}
                </>
              )}
            </button>

            <button
              type="button"
              disabled={busyStep !== null || !currentMdCache || Boolean(currentAdCache)}
              onClick={() => openFallbackModal('AD')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                currentAdCache
                  ? 'border-[#14532D]/30 bg-[#14532D]/10 text-[#14532D] cursor-not-allowed opacity-75'
                  : 'border-[#D6CEBE] bg-[#FBF9F5] text-[#1E3A8A] hover:bg-[#EBE5D8] disabled:opacity-50 disabled:cursor-not-allowed'
              }`}
            >
              {currentAdCache ? (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  AD Fallback Locked
                </>
              ) : (
                <>
                  <Terminal className="w-3.5 h-3.5" />
                  Consolidated Prompt / Fallback
                </>
              )}
            </button>
          </div>
        </section>
      </div>

      {/* Step 3: PD Cache -> Creates the 7 Event Ledgers (Moon Included, Requires Locked MD + AD) */}
      <section className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] p-6 space-y-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between border-b border-[#E5DFD3] pb-4">
          <div className="space-y-1.5">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#9A3412]">
              Step 3 · PD Cache → Generates Event Ledgers (Moon Included)
            </span>
            <h2 className="font-serif text-xl font-semibold text-[#1C1917]">
              PD Event Ledgers (7 Standalone Domains for {mdLord} &gt; {adLord})
            </h2>
            <p className="text-xs text-[#57534E] max-w-2xl">
              PD Cache restores full Moon transits (Tara Bala, Chandra Bala, PAR Moon exchanges,
              G1–G3 Gates) and creates the 7 actionable Event Ledgers (
              <span className="font-mono text-[#1C1917]">career.json</span>,{' '}
              <span className="font-mono text-[#1C1917]">relationships.json</span>,{' '}
              <span className="font-mono text-[#1C1917]">finance.json</span>, etc.). Prerequisites:{' '}
              <strong className={currentMdCache ? 'text-[#14532D]' : 'text-[#9A3412]'}>
                {mdLord} MD Cache {currentMdCache ? '✓' : 'Required'}
              </strong>{' '}
              ·{' '}
              <strong className={currentAdCache ? 'text-[#14532D]' : 'text-[#9A3412]'}>
                {adLord} AD Cache {currentAdCache ? '✓' : 'Required'}
              </strong>{' '}
              ·{' '}
              <strong className={currentTransit ? 'text-[#14532D]' : 'text-[#1E3A8A]'}>
                Full Moon Transits {currentTransit ? '✓' : '(Auto in Background)'}
              </strong>
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-3 shrink-0">
            <div className="space-y-1 min-w-[280px]">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                Pratyantardasha (PD) to Run (PD by PD)
              </label>
              <select
                value={selectedPdIndex}
                onChange={(e) => setSelectedPdIndex(Number(e.target.value))}
                className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-xs font-medium text-[#1C1917]"
              >
                {(selectedAdObj?.pds || []).map((p) => {
                  const doneCount = LIFELINE_DOMAINS.filter((d) =>
                    isSinglePdLockedInDomain(d.id, p.index)
                  ).length;
                  const overlaps = expectedPdIndicesForAd.includes(p.index);
                  return (
                    <option key={p.index} value={p.index}>
                      PD #{p.index}: {p.pdLord} ({p.startDate}..{p.endDate}) —{' '}
                      {doneCount === 7
                        ? '7/7 Locked ✓'
                        : doneCount > 0
                          ? `${doneCount}/7 Done`
                          : 'Pending'}
                      {!overlaps && currentTransit ? ' · No sample transits' : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            <button
              type="button"
              disabled={busyStep !== null || !canGeneratePdLedgers || allDomainsSinglePdLocked}
              onClick={handleRunAllSevenDomains}
              className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                allDomainsSinglePdLocked
                  ? 'border border-[#14532D]/30 bg-[#14532D]/10 text-[#14532D] cursor-not-allowed'
                  : 'bg-[#9A3412] text-[#FBF9F5] hover:bg-[#7C2D12] disabled:opacity-50 disabled:cursor-not-allowed'
              }`}
            >
              {allDomainsSinglePdLocked ? (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  PD #{selectedPdIndex} ({selectedPdObj?.pdLord || ''}) Locked Across All 7
                </>
              ) : (
                <>
                  <ArrowRight className="w-3.5 h-3.5" />
                  {busyStep === 'pd' && batchProgressText
                    ? `Updating 7 Ledgers for PD #${selectedPdIndex}...`
                    : selectedPdCompletedDomainCount > 0
                      ? `Update Remaining ${LIFELINE_DOMAINS.length - selectedPdCompletedDomainCount}/7 for PD #${selectedPdIndex} (${selectedPdObj?.pdLord || ''})`
                      : `Generate All 7 Ledgers for PD #${selectedPdIndex} (${selectedPdObj?.pdLord || ''}) · ${profileLabel}`}
                </>
              )}
            </button>

            <button
              type="button"
              disabled={busyStep !== null || !canGeneratePdLedgers || allDomainsSinglePdLocked}
              onClick={() => openFallbackModal('PD')}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                allDomainsSinglePdLocked
                  ? 'border-[#14532D]/30 bg-[#14532D]/10 text-[#14532D] cursor-not-allowed opacity-75'
                  : 'border-[#D6CEBE] bg-[#FBF9F5] text-[#1E3A8A] hover:bg-[#EBE5D8] disabled:opacity-50 disabled:cursor-not-allowed'
              }`}
            >
              {allDomainsSinglePdLocked ? (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  PD #{selectedPdIndex} Fallback Locked
                </>
              ) : (
                <>
                  <Terminal className="w-3.5 h-3.5" />
                  Consolidated Prompt / Fallback
                </>
              )}
            </button>
          </div>
        </div>

        {/* Active PD-by-PD Append Strip */}
        <div className="rounded-md border border-[#E5DFD3] bg-[#F3EFE6]/55 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[#57534E]">
            <span className="font-semibold text-[#1C1917]">
              PD-by-PD Sequence ({mdLord} &gt; {adLord}):
            </span>
            {(selectedAdObj?.pds || []).map((p) => {
              const doneCount = LIFELINE_DOMAINS.filter((d) =>
                isSinglePdLockedInDomain(d.id, p.index)
              ).length;
              const isSelected = p.index === selectedPdIndex;
              return (
                <button
                  key={p.index}
                  type="button"
                  onClick={() => setSelectedPdIndex(p.index)}
                  className={`transition-colors ${
                    isSelected
                      ? 'text-[#9A3412] font-semibold underline'
                      : doneCount === 7
                        ? 'text-[#14532D] hover:underline'
                        : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  #{p.index} {p.pdLord} ({doneCount}/7)
                </button>
              );
            })}
          </div>
          <span className="text-[#57534E]">
            1 JSON file per domain · Appends each PD
          </span>
        </div>

        {/* 7 Domain Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {LIFELINE_DOMAINS.map((dom) => {
            const saved = findDomainLedger(activeBucket, dom.id);
            const pdLocked = isSinglePdLockedInDomain(dom.id, selectedPdIndex);
            const isActiveDom = activeDomainId === dom.id;
            const processedCount = saved?.pdsProcessed.length || 0;
            return (
              <div
                key={dom.id}
                className={`border rounded-md p-4 space-y-2.5 transition-colors ${
                  isActiveDom
                    ? 'border-[#9A3412] bg-[#F3EFE6]/70'
                    : 'border-[#E5DFD3] bg-[#FBF9F5]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-mono text-xs font-semibold text-[#9A3412]">
                      {dom.id}.json
                    </div>
                    <h3 className="text-sm font-semibold text-[#1C1917]">{dom.shortLabel}</h3>
                  </div>
                  {pdLocked ? (
                    <Lock className="w-4 h-4 text-[#14532D] shrink-0" />
                  ) : saved ? (
                    <Check className="w-4 h-4 text-[#1E3A8A] shrink-0" />
                  ) : null}
                </div>

                <div className="font-mono text-[11px] tabular-nums text-[#57534E] space-y-1">
                  <div>
                    {saved
                      ? `${saved.totalTriggers} events · ${(saved.bytes / 1024).toFixed(1)} KB · ${processedCount}/${selectedAdObj?.pds.length || 9} PDs`
                      : `${dom.scenarios.length} scenarios · Empty`}
                  </div>
                  <div
                    className={`text-[11px] font-medium ${
                      pdLocked ? 'text-[#14532D]' : 'text-[#9A3412]'
                    }`}
                  >
                    PD #{selectedPdIndex} ({selectedPdObj?.pdLord || ''}):{' '}
                    {pdLocked ? 'Locked ✓' : 'Pending'}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busyStep !== null || !canGeneratePdLedgers || pdLocked}
                      onClick={() => handleRunSingleDomainLedger(dom.id)}
                      className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        pdLocked
                          ? 'border-[#14532D]/30 bg-[#14532D]/10 text-[#14532D] cursor-not-allowed opacity-80'
                          : 'border-[#D6CEBE] bg-[#FBF9F5] text-[#1C1917] hover:bg-[#EBE5D8] disabled:opacity-45 disabled:cursor-not-allowed'
                      }`}
                    >
                      {pdLocked ? (
                        <>
                          <Lock className="w-3 h-3" />
                          Locked
                        </>
                      ) : saved ? (
                        `Append PD #${selectedPdIndex}`
                      ) : (
                        `Generate PD #${selectedPdIndex}`
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={busyStep !== null || !canGeneratePdLedgers || pdLocked}
                      onClick={() => openFallbackModal('PD', dom.id)}
                      className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-medium transition-colors ${
                        pdLocked
                          ? 'border-[#14532D]/30 bg-[#14532D]/10 text-[#14532D] cursor-not-allowed opacity-80'
                          : 'border-[#D6CEBE] bg-[#FBF9F5] text-[#1E3A8A] hover:bg-[#EBE5D8] disabled:opacity-45 disabled:cursor-not-allowed'
                      }`}
                    >
                      {pdLocked ? 'Locked' : 'Fallback'}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveDomainId(dom.id);
                      setLedgerViewTab('pd');
                    }}
                    className="text-[11px] font-medium text-[#1E3A8A] hover:underline"
                  >
                    Open Ledger
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* THREE SEPARATE LEDGERS + CREATED CACHES DIRECTORY */}
      <div className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] overflow-hidden">
        <div className="border-b border-[#E5DFD3] bg-[#F3EFE6]/70 px-5 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EBE5D8] rounded-md">
            {(
              [
                [
                  'md',
                  `1. MD Cache Ledger (${activeBucket?.mdCaches.length || 0})`,
                ],
                [
                  'ad',
                  `2. AD Cache Ledger (${activeBucket?.adCaches.length || 0})`,
                ],
                [
                  'pd',
                  `3. PD Event Ledger: ${activeDomainId}.json (${currentDomainLedger?.totalTriggers || 0})`,
                ],
                [
                  'created',
                  `Created Caches Directory (${totalCreatedMdAdCount})`,
                ],
              ] as const
            ).map(([t, label]) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setCompareMode(false);
                  setLedgerViewTab(t);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  !compareMode && ledgerViewTab === t
                    ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            {!compareMode && (ledgerViewTab === 'md' || ledgerViewTab === 'ad') && (
              <div className="flex items-center gap-1 p-0.5 bg-[#EBE5D8] rounded">
                <button
                  type="button"
                  onClick={() => setRawJsonMode(false)}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded ${
                    !rawJsonMode ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs' : 'text-[#57534E]'
                  }`}
                >
                  Formatted
                </button>
                <button
                  type="button"
                  onClick={() => setRawJsonMode(true)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded ${
                    rawJsonMode ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs' : 'text-[#57534E]'
                  }`}
                >
                  <FileJson className="w-3 h-3" />
                  Raw JSON
                </button>
              </div>
            )}
            {loadingCaches && <span className="text-xs text-[#57534E]">Refreshing...</span>}
          </div>
        </div>

        <div className="p-6">
          {compareMode ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {(['gemini', 'anthropic'] as const).map((prof) => {
                const bucket = prof === 'gemini' ? geminiBucket : anthropicBucket;
                const md = findMd(bucket);
                const ad = findAd(bucket);
                const domLedger = findDomainLedger(bucket, activeDomainId);

                return (
                  <div key={prof} className="border border-[#E5DFD3] rounded-lg p-4 space-y-4">
                    <div className="flex items-baseline justify-between border-b border-[#E5DFD3] pb-2">
                      <h3
                        className={`font-serif text-lg font-semibold ${
                          prof === 'gemini' ? 'text-[#9A3412]' : 'text-[#1E3A8A]'
                        }`}
                      >
                        {getModelProfileLabel(prof)}
                      </h3>
                      <span className="font-mono text-xs text-[#57534E]">
                        {ledgerViewTab === 'pd'
                          ? domLedger
                            ? `${domLedger.fileName} · ${domLedger.totalTriggers} events`
                            : `No ${activeDomainId}.json`
                          : ledgerViewTab === 'ad'
                            ? ad
                              ? ad.modelUsed
                              : 'No AD Cache'
                            : md
                              ? md.modelUsed
                              : 'No MD Cache'}
                      </span>
                    </div>

                    {ledgerViewTab === 'pd' && (
                      <div className="space-y-3 max-h-[540px] overflow-auto">
                        {!domLedger ? (
                          <p className="text-xs text-[#57534E]">
                            No {getModelProfileLabel(prof)} {activeDomainId}.json generated yet for{' '}
                            {mdLord} &gt; {adLord}.
                          </p>
                        ) : (
                          domLedger.triggers.slice(0, 60).map((tr) => (
                            <div
                              key={tr.triggerId}
                              className="border-b border-[#E5DFD3]/70 pb-2.5 space-y-1 text-xs"
                            >
                              <div className="font-mono text-[11px] text-[#57534E]">
                                <span className="text-[#1C1917] font-semibold">
                                  PD #{tr.pdIndex} {tr.pdLord}
                                </span>{' '}
                                · {tr.dateWindow} · {tr.scenarioId} · {tr.polarity}
                              </div>
                              <div className="font-mono text-[11px] text-[#9A3412]">
                                {tr.primaryTrigger} ({tr.lunarContext})
                              </div>
                              <p className="text-[#1C1917]/90 leading-relaxed">
                                {tr.eventDescription}
                              </p>
                            </div>
                          ))
                        )}
                      </div>
                    )}

                    {ledgerViewTab === 'ad' && (
                      <div className="space-y-3 max-h-[540px] overflow-auto text-xs">
                        {!ad ? (
                          <p className="text-xs text-[#57534E]">
                            No {getModelProfileLabel(prof)} AD Cache generated yet.
                          </p>
                        ) : (
                          <>
                            <p className="text-[#1C1917]">
                              <strong>ADCHAMBER:</strong> {ad.adChamber.adLordPlacement} · Axis{' '}
                              {ad.adChamber.mdAdAxis} · {ad.adChamber.netChamberTone}
                            </p>
                            {ad.domains.map((d) => (
                              <div
                                key={d.domainId}
                                className="space-y-1.5 border-t border-[#E5DFD3] pt-2"
                              >
                                <div className="font-semibold uppercase text-[11px] text-[#57534E]">
                                  {d.domainId}
                                </div>
                                {d.scenarios.map((s) => (
                                  <div key={s.scenarioId} className="text-[#1C1917]/90">
                                    <span className="font-mono font-semibold text-[#9A3412]">
                                      {s.scenarioId}
                                    </span>{' '}
                                    ({s.activationState}): {s.adUnfoldingNarrative}
                                  </div>
                                ))}
                              </div>
                            ))}
                          </>
                        )}
                      </div>
                    )}

                    {ledgerViewTab === 'md' && (
                      <div className="space-y-3 max-h-[540px] overflow-auto text-xs">
                        {!md ? (
                          <p className="text-xs text-[#57534E]">
                            No {getModelProfileLabel(prof)} MD Cache generated yet.
                          </p>
                        ) : (
                          <>
                            <p className="text-[#1C1917]">
                              <strong>{md.mdLord}:</strong> {md.mdLordProfile.macroTheme}
                            </p>
                            {md.domains.map((d) => (
                              <div
                                key={d.domainId}
                                className="space-y-1.5 border-t border-[#E5DFD3] pt-2"
                              >
                                <div className="font-semibold text-[#1C1917]">
                                  {d.domainName} ({d.baselinePromiseScore}%)
                                </div>
                                {d.scenarios.map((s) => (
                                  <div key={s.scenarioId} className="text-[#57534E]">
                                    <span className="font-mono text-[#9A3412]">{s.scenarioId}</span>{' '}
                                    [{s.polarity}]: {s.macroPromise}
                                  </div>
                                ))}
                              </div>
                            ))}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <>
              {/* CREATED CACHES DIRECTORY (ALL MD & AD CACHES ON DISK) */}
              {ledgerViewTab === 'created' && (
                <div className="space-y-6">
                  <div className="border-b border-[#E5DFD3] pb-3 flex flex-wrap items-baseline justify-between gap-3">
                    <div>
                      <h3 className="font-serif text-lg font-semibold text-[#1C1917]">
                        Created MD &amp; AD Caches Stored on System
                      </h3>
                      <p className="text-xs text-[#57534E]">
                        Server folder:{' '}
                        <span className="font-mono text-[#1C1917]">
                          data/profiles/{bundle.profile.personId}/caches/
                        </span>{' '}
                        · Inspect any one-time MD Cache or AD Cache saved for Gemini or Anthropic
                        Claude.
                      </p>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-[#57534E]">
                      {totalCreatedMdAdCount} cache file(s) found
                    </span>
                  </div>

                  {totalCreatedMdAdCount === 0 ? (
                    <div className="border border-dashed border-[#D6CEBE] rounded-md p-6 text-center text-xs text-[#57534E]">
                      No MD Cache or AD Cache files have been created yet for{' '}
                      <span className="font-mono text-[#1C1917]">{bundle.profile.personId}</span>.
                      Use Steps 1 &amp; 2 above (or Manual Fallback) to create your one-time MD and
                      AD caches.
                    </div>
                  ) : (
                    <div className="space-y-6">
                      {(['gemini', 'anthropic'] as const).map((prof) => {
                        const bucket = prof === 'gemini' ? geminiBucket : anthropicBucket;
                        const mdList = bucket?.mdCaches || [];
                        const adList = bucket?.adCaches || [];
                        if (mdList.length === 0 && adList.length === 0) return null;

                        return (
                          <div key={prof} className="space-y-3">
                            <div className="flex items-center justify-between">
                              <h4
                                className={`font-serif text-base font-semibold ${
                                  prof === 'gemini' ? 'text-[#9A3412]' : 'text-[#1E3A8A]'
                                }`}
                              >
                                {getModelProfileLabel(prof)} Profile ({mdList.length} MD ·{' '}
                                {adList.length} AD)
                              </h4>
                              <span className="font-mono text-[11px] text-[#57534E]">
                                {prof === activeProfile ? 'Active Logged-In Profile' : 'Saved Profile'}
                              </span>
                            </div>

                            <div className="divide-y divide-[#E5DFD3] border border-[#E5DFD3] rounded-md">
                              {mdList.map((m) => {
                                const fileName = `md_${m.mdLord.toLowerCase().replace(/[^a-z0-9]/g, '')}.json`;
                                const itemKey = `${prof}:md:${m.mdLord}`;
                                const isExpanded = expandedCreatedJsonKey === itemKey;
                                return (
                                  <div key={itemKey} className="p-4 space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                      <div className="space-y-1">
                                        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                                          <span className="font-semibold text-[#9A3412]">
                                            MD CACHE
                                          </span>
                                          <span className="font-semibold text-[#1C1917]">
                                            {m.mdLord} MD
                                          </span>
                                          <span className="text-[#57534E]">({m.mdSpan})</span>
                                          <span className="text-[#57534E]">
                                            · Age {m.ageBracket.from}–{m.ageBracket.to} yrs
                                          </span>
                                        </div>
                                        <div className="font-mono text-[11px] text-[#57534E]">
                                          data/profiles/{bundle.profile.personId}/caches/{prof}/
                                          {fileName} · {m.modelUsed} ·{' '}
                                          {new Date(m.generatedAt).toLocaleString()}
                                        </div>
                                      </div>

                                      <div className="flex flex-wrap items-center gap-2">
                                        {prof === activeProfile && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              handleSelectMd(m.mdLord);
                                              setRawJsonMode(false);
                                              setLedgerViewTab('md');
                                            }}
                                            className="rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1 text-xs font-medium text-[#1C1917] hover:bg-[#EBE5D8]"
                                          >
                                            Open Ledger
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setExpandedCreatedJsonKey(isExpanded ? null : itemKey)
                                          }
                                          className="inline-flex items-center gap-1 rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1 text-xs font-medium text-[#1E3A8A] hover:bg-[#EBE5D8]"
                                        >
                                          <FileJson className="w-3.5 h-3.5" />
                                          {isExpanded ? 'Hide JSON' : 'View JSON'}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleCopyCacheJson(itemKey, m)}
                                          className="inline-flex items-center gap-1 rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1 text-xs font-medium text-[#1C1917] hover:bg-[#EBE5D8]"
                                        >
                                          <Copy className="w-3 h-3" />
                                          {copiedCacheKey === itemKey ? 'Copied' : 'Copy'}
                                        </button>
                                      </div>
                                    </div>

                                    {isExpanded && (
                                      <pre className="max-h-[420px] overflow-auto rounded border border-[#D6CEBE] bg-[#F3EFE6]/60 p-3 font-mono text-[11px] leading-relaxed text-[#1C1917] whitespace-pre-wrap">
                                        {JSON.stringify(m, null, 2)}
                                      </pre>
                                    )}
                                  </div>
                                );
                              })}

                              {adList.map((a) => {
                                const adFileKey = `${a.mdLord.toLowerCase().replace(/[^a-z0-9]/g, '')}_${a.adLord.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
                                const fileName = `ad_${adFileKey}.json`;
                                const itemKey = `${prof}:ad:${adFileKey}`;
                                const isExpanded = expandedCreatedJsonKey === itemKey;
                                return (
                                  <div key={itemKey} className="p-4 space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                      <div className="space-y-1">
                                        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                                          <span className="font-semibold text-[#1E3A8A]">
                                            AD CACHE
                                          </span>
                                          <span className="font-semibold text-[#1C1917]">
                                            {a.mdLord} &gt; {a.adLord} AD
                                          </span>
                                          <span className="text-[#57534E]">({a.adSpan})</span>
                                          <span className="text-[#57534E]">
                                            · Age {a.ageBracket.from}–{a.ageBracket.to} yrs
                                          </span>
                                        </div>
                                        <div className="font-mono text-[11px] text-[#57534E]">
                                          data/profiles/{bundle.profile.personId}/caches/{prof}/
                                          {fileName} · {a.modelUsed} ·{' '}
                                          {new Date(a.generatedAt).toLocaleString()}
                                        </div>
                                      </div>

                                      <div className="flex flex-wrap items-center gap-2">
                                        {prof === activeProfile && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setMdLord(a.mdLord);
                                              setAdLord(a.adLord);
                                              setRawJsonMode(false);
                                              setLedgerViewTab('ad');
                                            }}
                                            className="rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1 text-xs font-medium text-[#1C1917] hover:bg-[#EBE5D8]"
                                          >
                                            Open Ledger
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setExpandedCreatedJsonKey(isExpanded ? null : itemKey)
                                          }
                                          className="inline-flex items-center gap-1 rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1 text-xs font-medium text-[#1E3A8A] hover:bg-[#EBE5D8]"
                                        >
                                          <FileJson className="w-3.5 h-3.5" />
                                          {isExpanded ? 'Hide JSON' : 'View JSON'}
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => handleCopyCacheJson(itemKey, a)}
                                          className="inline-flex items-center gap-1 rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1 text-xs font-medium text-[#1C1917] hover:bg-[#EBE5D8]"
                                        >
                                          <Copy className="w-3 h-3" />
                                          {copiedCacheKey === itemKey ? 'Copied' : 'Copy'}
                                        </button>
                                      </div>
                                    </div>

                                    {isExpanded && (
                                      <pre className="max-h-[420px] overflow-auto rounded border border-[#D6CEBE] bg-[#F3EFE6]/60 p-3 font-mono text-[11px] leading-relaxed text-[#1C1917] whitespace-pre-wrap">
                                        {JSON.stringify(a, null, 2)}
                                      </pre>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* 1. SEPARATE MD CACHE LEDGER */}
              {ledgerViewTab === 'md' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5DFD3] pb-3">
                    <div>
                      <h3 className="font-serif text-lg font-semibold text-[#1C1917]">
                        MD Cache Ledger (One-Time Natal Promise · {profileLabel})
                      </h3>
                      <p className="text-xs text-[#57534E]">
                        Stored at <span className="font-mono">caches/{activeProfile}/md_&lt;lord&gt;.json</span> ·
                        Moon transits excluded · Locked once created.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {(activeBucket?.mdCaches || []).map((m) => (
                        <button
                          key={m.mdLord}
                          type="button"
                          onClick={() => handleSelectMd(m.mdLord)}
                          className={`rounded border px-2.5 py-1 font-mono text-xs transition-colors ${
                            m.mdLord.toLowerCase() === mdLord.toLowerCase()
                              ? 'border-[#9A3412] bg-[#9A3412] text-[#FBF9F5]'
                              : 'border-[#D6CEBE] bg-[#FBF9F5] text-[#1C1917] hover:bg-[#EBE5D8]'
                          }`}
                        >
                          {m.mdLord} MD ({m.ageBracket.from}–{m.ageBracket.to}y)
                        </button>
                      ))}
                      {currentMdCache && (
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyCacheJson(`md-tab:${currentMdCache.mdLord}`, currentMdCache)
                          }
                          className="inline-flex items-center gap-1 rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1 text-xs font-medium text-[#1C1917] hover:bg-[#EBE5D8]"
                        >
                          <Copy className="w-3 h-3" />
                          {copiedCacheKey === `md-tab:${currentMdCache.mdLord}`
                            ? 'Copied JSON'
                            : 'Copy JSON'}
                        </button>
                      )}
                    </div>
                  </div>

                  {!currentMdCache ? (
                    <p className="text-sm text-[#57534E]">
                      No {profileLabel} MD Cache ledger exists yet for <strong>{mdLord}</strong>.
                      Select your Mahadasha and Age Bracket in Step 1 above to create it once.
                    </p>
                  ) : rawJsonMode ? (
                    <pre className="max-h-[600px] overflow-auto rounded border border-[#E5DFD3] bg-[#F3EFE6]/60 p-4 font-mono text-xs leading-relaxed text-[#1C1917] whitespace-pre-wrap">
                      {JSON.stringify(currentMdCache, null, 2)}
                    </pre>
                  ) : (
                    <>
                      <div className="border border-[#E5DFD3] rounded-md p-4 bg-[#F3EFE6]/45 space-y-1 text-xs">
                        <div className="font-mono text-[#9A3412] font-semibold">
                          {currentMdCache.mdLord} MD ({currentMdCache.mdSpan}) · Age{' '}
                          {currentMdCache.ageBracket.from}–{currentMdCache.ageBracket.to} yrs ·{' '}
                          {currentMdCache.modelUsed} · One-Time Locked
                        </div>
                        <p className="text-[#1C1917]">
                          {currentMdCache.mdLordProfile.d1Placement} · Owns{' '}
                          {currentMdCache.mdLordProfile.ownsHouses.join(', ')} ·{' '}
                          {currentMdCache.mdLordProfile.nakshatraDispositorChain}
                        </p>
                        <p className="text-[#57534E]">{currentMdCache.mdLordProfile.macroTheme}</p>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {currentMdCache.domains.map((dom) => (
                          <div
                            key={dom.domainId}
                            className="border border-[#E5DFD3] rounded-md p-4 space-y-2.5"
                          >
                            <div className="flex items-baseline justify-between">
                              <h4 className="font-serif text-base font-semibold text-[#1C1917]">
                                {dom.domainName}
                              </h4>
                              <span className="font-mono text-xs font-semibold text-[#9A3412]">
                                {dom.baselinePromiseScore}%
                              </span>
                            </div>
                            <div className="space-y-2 text-xs">
                              {dom.scenarios.map((sc) => (
                                <div
                                  key={sc.scenarioId}
                                  className="border-t border-[#E5DFD3]/70 pt-2"
                                >
                                  <div className="font-mono text-[11px] text-[#57534E]">
                                    <span className="font-semibold text-[#9A3412]">
                                      {sc.scenarioId}
                                    </span>{' '}
                                    · {sc.corridorId} · {sc.polarity} · Age: {sc.ageRelevance}
                                  </div>
                                  <p className="mt-0.5 text-[#1C1917]/90 leading-relaxed">
                                    {sc.macroPromise}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* 2. SEPARATE AD CACHE LEDGER */}
              {ledgerViewTab === 'ad' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5DFD3] pb-3">
                    <div>
                      <h3 className="font-serif text-lg font-semibold text-[#1C1917]">
                        AD Cache Ledger (One-Time AD Unfolding · {profileLabel})
                      </h3>
                      <p className="text-xs text-[#57534E]">
                        Stored at{' '}
                        <span className="font-mono">
                          caches/{activeProfile}/ad_&lt;md&gt;_&lt;ad&gt;.json
                        </span>{' '}
                        · Moon transits excluded · Locked once created.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {(activeBucket?.adCaches || []).map((a) => (
                        <button
                          key={`${a.mdLord}_${a.adLord}`}
                          type="button"
                          onClick={() => {
                            setMdLord(a.mdLord);
                            setAdLord(a.adLord);
                          }}
                          className={`rounded border px-2.5 py-1 font-mono text-xs transition-colors ${
                            a.mdLord.toLowerCase() === mdLord.toLowerCase() &&
                            a.adLord.toLowerCase() === adLord.toLowerCase()
                              ? 'border-[#1E3A8A] bg-[#1E3A8A] text-[#FBF9F5]'
                              : 'border-[#D6CEBE] bg-[#FBF9F5] text-[#1C1917] hover:bg-[#EBE5D8]'
                          }`}
                        >
                          {a.mdLord} &gt; {a.adLord} ({a.ageBracket.from}–{a.ageBracket.to}y)
                        </button>
                      ))}
                      {currentAdCache && (
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyCacheJson(
                              `ad-tab:${currentAdCache.mdLord}_${currentAdCache.adLord}`,
                              currentAdCache
                            )
                          }
                          className="inline-flex items-center gap-1 rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1 text-xs font-medium text-[#1C1917] hover:bg-[#EBE5D8]"
                        >
                          <Copy className="w-3 h-3" />
                          {copiedCacheKey ===
                          `ad-tab:${currentAdCache.mdLord}_${currentAdCache.adLord}`
                            ? 'Copied JSON'
                            : 'Copy JSON'}
                        </button>
                      )}
                    </div>
                  </div>

                  {!currentAdCache ? (
                    <p className="text-sm text-[#57534E]">
                      No {profileLabel} AD Cache ledger exists yet for{' '}
                      <strong>
                        {mdLord} &gt; {adLord}
                      </strong>
                      . Select the AD, Age Bracket, and Prompt in Step 2 above to fire it once (or
                      import via Manual Fallback).
                    </p>
                  ) : rawJsonMode ? (
                    <pre className="max-h-[600px] overflow-auto rounded border border-[#E5DFD3] bg-[#F3EFE6]/60 p-4 font-mono text-xs leading-relaxed text-[#1C1917] whitespace-pre-wrap">
                      {JSON.stringify(currentAdCache, null, 2)}
                    </pre>
                  ) : (
                    <>
                      <div className="border border-[#E5DFD3] rounded-md p-4 bg-[#F3EFE6]/45 space-y-1.5 text-xs">
                        <div className="font-mono text-[#1E3A8A] font-semibold">
                          {currentAdCache.mdLord} &gt; {currentAdCache.adLord} (
                          {currentAdCache.adSpan}) · Age {currentAdCache.ageBracket.from}–
                          {currentAdCache.ageBracket.to} yrs · {currentAdCache.modelUsed} · One-Time
                          Locked
                        </div>
                        <p className="text-[#1C1917]">
                          <strong>ADCHAMBER:</strong> {currentAdCache.adChamber.adLordPlacement} ·
                          Ruled {currentAdCache.adChamber.ruledHouses.join(', ')} · Axis{' '}
                          {currentAdCache.adChamber.mdAdAxis} ·{' '}
                          {currentAdCache.adChamber.netChamberTone}
                        </p>
                        {currentAdCache.macroTransitHighlights.length > 0 && (
                          <ul className="list-disc pl-4 text-[#57534E] space-y-0.5">
                            {currentAdCache.macroTransitHighlights.map((h, i) => (
                              <li key={i}>{h}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {currentAdCache.domains.map((dom) => (
                          <div
                            key={dom.domainId}
                            className="border border-[#E5DFD3] rounded-md p-4 space-y-2.5"
                          >
                            <h4 className="font-serif text-base font-semibold text-[#1C1917] uppercase text-xs tracking-wider">
                              {dom.domainId}
                            </h4>
                            <div className="space-y-2 text-xs">
                              {dom.scenarios.map((sc) => (
                                <div
                                  key={sc.scenarioId}
                                  className="border-t border-[#E5DFD3]/70 pt-2"
                                >
                                  <div className="font-mono text-[11px] text-[#57534E]">
                                    <span className="font-semibold text-[#9A3412]">
                                      {sc.scenarioId}
                                    </span>{' '}
                                    · {sc.adCorridorId} · {sc.activationState}
                                  </div>
                                  <p className="mt-0.5 text-[#1C1917]/90 leading-relaxed">
                                    {sc.adUnfoldingNarrative}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* 3. SEPARATE PD EVENT LEDGERS */}
              {ledgerViewTab === 'pd' && (
                <div className="space-y-5">
                  {!currentDomainLedger ? (
                    <p className="text-sm text-[#57534E]">
                      PD Event Ledger{' '}
                      <span className="font-mono text-[#1C1917]">{activeDomainId}.json</span> has
                      not been created yet under{' '}
                      <strong className="text-[#1C1917]">{profileLabel}</strong> for {mdLord} &gt;{' '}
                      {adLord}. Ensure MD Cache &amp; AD Cache are created, then click{' '}
                      <em>Generate</em> in Step 3 above (or import via Manual Fallback).
                    </p>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs font-mono text-[#57534E]">
                        <span>
                          PD Event Ledger File: caches/{activeProfile}/ledgers/{adKey}/
                          {currentDomainLedger.fileName}
                        </span>
                        <span className="tabular-nums">
                          {currentDomainLedger.totalTriggers} events ·{' '}
                          {(currentDomainLedger.bytes / 1024).toFixed(1)} KB ·{' '}
                          {currentDomainLedger.modelUsed} · Moon Included
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                        {currentDomainLedger.pdsProcessed.map((p) => (
                          <div
                            key={p.pdIndex}
                            className="border border-[#E5DFD3] rounded-md p-3 bg-[#F3EFE6]/45 space-y-1"
                          >
                            <div className="flex items-baseline justify-between text-xs font-mono">
                              <span className="font-semibold text-[#9A3412]">
                                PD #{p.pdIndex} {p.pdLord}
                              </span>
                              <span className="tabular-nums text-[#57534E]">
                                {p.triggerCount} hits
                              </span>
                            </div>
                            <div className="font-mono text-[11px] text-[#57534E]">{p.pdSpan}</div>
                            <p className="text-xs text-[#1C1917]/80 line-clamp-2">
                              {p.pdCapabilitySummary}
                            </p>
                          </div>
                        ))}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <select
                          value={filterPd}
                          onChange={(e) => setFilterPd(e.target.value)}
                          className="rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-xs"
                        >
                          <option value="all">All Processed PDs</option>
                          {currentDomainLedger.pdsProcessed.map((p) => (
                            <option key={p.pdIndex} value={String(p.pdIndex)}>
                              PD #{p.pdIndex}: {p.pdLord}
                            </option>
                          ))}
                        </select>

                        <select
                          value={filterPolarity}
                          onChange={(e) => setFilterPolarity(e.target.value)}
                          className="rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-xs"
                        >
                          <option value="all">All Polarities</option>
                          <option value="Breakthrough">Breakthrough</option>
                          <option value="Supportive">Supportive</option>
                          <option value="Mixed">Mixed</option>
                          <option value="Caution">Caution</option>
                          <option value="Friction">Friction</option>
                        </select>

                        <input
                          type="search"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Search PAR, Gate, scenario..."
                          className="rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-xs"
                        />
                      </div>

                      <div className="divide-y divide-[#E5DFD3] border border-[#E5DFD3] rounded-md">
                        {filteredTriggers.map((tr) => (
                          <div key={tr.triggerId} className="p-4 space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                              <div className="flex flex-wrap items-center gap-2 text-[#57534E]">
                                <span className="font-semibold text-[#1C1917]">
                                  PD #{tr.pdIndex} {tr.pdLord}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums text-[#1C1917]">{tr.dateWindow}</span>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#9A3412]">{tr.scenarioId}</span>
                                <span aria-hidden="true">·</span>
                                <span>{tr.corridorId}</span>
                              </div>
                              <span
                                className={`font-semibold ${
                                  tr.polarity === 'Breakthrough' || tr.polarity === 'Supportive'
                                    ? 'text-[#14532D]'
                                    : tr.polarity === 'Friction' || tr.polarity === 'Caution'
                                      ? 'text-[#9A3412]'
                                      : 'text-[#1E3A8A]'
                                }`}
                              >
                                {tr.polarity}
                              </span>
                            </div>
                            <div className="font-mono text-[11px] text-[#1E3A8A]">
                              {tr.primaryTrigger} · {tr.lunarContext}
                            </div>
                            <p className="text-xs leading-relaxed text-[#1C1917]">
                              {tr.eventDescription}
                            </p>
                          </div>
                        ))}
                      </div>
                    </>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Consolidated Prompt & Manual Fallback Import Modal (MD, AD, PD) */}
      {fallbackModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1C1917]/45 p-4">
          <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-lg border border-[#D6CEBE] bg-[#FBF9F5] shadow-lg">
            {/* Modal Header */}
            <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-[#E5DFD3] bg-[#F3EFE6] px-6 py-4">
              <div className="space-y-1">
                <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#9A3412]">
                  Manual Fallback · {fallbackLayer} Layer · {profileLabel} Profile
                </div>
                <h3 className="font-serif text-xl font-semibold text-[#1C1917]">
                  Copy Consolidated Prompt &amp; Import External LLM Cache
                </h3>
                <p className="text-xs text-[#57534E]">
                  Run this consolidated prompt in ChatGPT, Claude Web, or any LLM when your primary
                  API is unavailable, then paste the JSON output below to build &amp; verify the
                  saved cache file.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFallbackModalOpen(false)}
                className="rounded p-1.5 text-[#57534E] hover:bg-[#EBE5D8] hover:text-[#1C1917]"
                aria-label="Close fallback dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* PD-by-PD or Full-Domain Multi-PD Selector inside Consolidated Fallback Modal */}
              {fallbackLayer === 'PD' && (
                <div className="space-y-3 rounded-md border border-[#E5DFD3] bg-[#F3EFE6]/55 p-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="space-y-1">
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                        Domain Event Ledger
                      </label>
                      <select
                        value={fallbackDomainId}
                        onChange={(e) => {
                          const nextDom = e.target.value as DomainId;
                          setFallbackDomainId(nextDom);
                          setFallbackVerification(null);
                          fetchFallbackPrompt({
                            layer: 'PD',
                            domainId: nextDom,
                            pdScope: fallbackPdScope,
                            pdIndex: fallbackPdIndex,
                          });
                        }}
                        className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1.5 text-xs font-medium text-[#1C1917]"
                      >
                        {LIFELINE_DOMAINS.map((d) => {
                          const locked =
                            fallbackPdScope === 'all'
                              ? isDomainLocked(d.id)
                              : isSinglePdLockedInDomain(d.id, fallbackPdIndex);
                          return (
                            <option key={d.id} value={d.id} disabled={locked}>
                              {d.id}.json — {d.shortLabel}
                              {locked
                                ? fallbackPdScope === 'all'
                                  ? ' (All PDs Locked ✓)'
                                  : ` (PD #${fallbackPdIndex} Locked ✓)`
                                : ''}
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                        Consolidated Scope
                      </label>
                      <select
                        value={fallbackPdScope}
                        onChange={(e) => {
                          const nextScope = e.target.value as 'single' | 'all';
                          setFallbackPdScope(nextScope);
                          setFallbackVerification(null);
                          fetchFallbackPrompt({
                            layer: 'PD',
                            domainId: fallbackDomainId,
                            pdScope: nextScope,
                            pdIndex: fallbackPdIndex,
                          });
                        }}
                        className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1.5 text-xs font-medium text-[#1C1917]"
                      >
                        <option value="single">Single PD Slice (PD by PD)</option>
                        <option value="all">
                          All Overlapping PDs ({expectedPdIndicesForAd.length}) for This Domain
                        </option>
                      </select>
                    </div>

                    {fallbackPdScope === 'single' && (
                      <div className="space-y-1">
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                          Target PD Slice (Moon Included)
                        </label>
                        <select
                          value={fallbackPdIndex}
                          onChange={(e) => {
                            const nextIdx = Number(e.target.value);
                            setFallbackPdIndex(nextIdx);
                            setFallbackVerification(null);
                            fetchFallbackPrompt({
                              layer: 'PD',
                              domainId: fallbackDomainId,
                              pdScope: fallbackPdScope,
                              pdIndex: nextIdx,
                            });
                          }}
                          className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1.5 text-xs font-medium text-[#1C1917]"
                        >
                          {(selectedAdObj?.pds || []).map((p) => {
                            const pdLocked = isSinglePdLockedInDomain(fallbackDomainId, p.index);
                            return (
                              <option key={p.index} value={p.index} disabled={pdLocked}>
                                PD #{p.index}: {p.pdLord} ({p.startDate}..{p.endDate})
                                {pdLocked ? ' — Locked ✓' : ''}
                              </option>
                            );
                          })}
                        </select>
                      </div>
                    )}
                  </div>

                  {/* Quick 7-Domain Progress Stepper */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px] font-mono">
                    <span className="text-[#57534E] mr-1">
                      {fallbackPdScope === 'all'
                        ? `All PDs across 7 Ledgers:`
                        : `PD #${fallbackPdIndex} across 7 Ledgers:`}
                    </span>
                    {LIFELINE_DOMAINS.map((d) => {
                      const done =
                        fallbackPdScope === 'all'
                          ? isDomainLocked(d.id)
                          : isSinglePdLockedInDomain(d.id, fallbackPdIndex);
                      const isCurrent = d.id === fallbackDomainId;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          disabled={done}
                          onClick={() => {
                            setFallbackDomainId(d.id);
                            setFallbackVerification(null);
                            fetchFallbackPrompt({
                              layer: 'PD',
                              domainId: d.id,
                              pdScope: fallbackPdScope,
                              pdIndex: fallbackPdIndex,
                            });
                          }}
                          className={`rounded border px-2 py-0.5 transition-colors ${
                            done
                              ? 'border-[#14532D]/30 bg-[#14532D]/10 text-[#14532D] cursor-not-allowed'
                              : isCurrent
                                ? 'border-[#9A3412] bg-[#9A3412] text-[#FBF9F5]'
                                : 'border-[#D6CEBE] bg-[#FBF9F5] text-[#1C1917] hover:bg-[#EBE5D8]'
                          }`}
                        >
                          {done ? '✓' : '○'} {d.shortLabel}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {(fallbackPromptMeta?.alreadyLocked || modalTargetLocked) && !fallbackVerification && (
                <div className="rounded-md border border-[#9A3412]/30 bg-[#9A3412]/5 px-4 py-3 text-xs text-[#9A3412]">
                  Notice: This {fallbackLayer} target is already created and locked on {profileLabel}.
                  Regenerating or importing over a locked cache/ledger is disabled.
                </div>
              )}

              {fallbackError && (
                <div className="rounded-md border border-[#9A3412]/35 bg-[#9A3412]/10 px-4 py-3 text-xs text-[#9A3412]">
                  {fallbackError}
                </div>
              )}

              {/* Step A: Consolidated Prompt Copy Box */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-[#1C1917]">
                      1. Consolidated Prompt to Run Externally
                    </h4>
                    {fallbackPromptMeta && (
                      <div className="font-mono text-[11px] tabular-nums text-[#57534E]">
                        {fallbackPromptMeta.targetLabel} ·{' '}
                        {fallbackPromptMeta.charCount.toLocaleString()} chars (~
                        {fallbackPromptMeta.estimatedTokens.toLocaleString()} tokens) ·{' '}
                        {fallbackPromptMeta.transitInfo?.moonIncluded
                          ? 'Moon Included ✓'
                          : 'Moon Excluded'}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={fallbackLoadingPrompt || !fallbackPromptText}
                    onClick={() => {
                      navigator.clipboard.writeText(fallbackPromptText);
                      setFallbackCopiedPrompt(true);
                      setTimeout(() => setFallbackCopiedPrompt(false), 1800);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#1C1917] px-3.5 py-2 text-xs font-medium text-[#FBF9F5] hover:bg-[#1C1917]/85 disabled:opacity-50 whitespace-nowrap"
                  >
                    {fallbackCopiedPrompt ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#86EFAC]" />
                        Prompt Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy Consolidated Prompt
                      </>
                    )}
                  </button>
                </div>

                {fallbackPromptMeta?.difficultyNote && (
                  <p className="text-[11px] text-[#1E3A8A] bg-[#1E3A8A]/5 border border-[#1E3A8A]/20 rounded px-3 py-2">
                    {fallbackPromptMeta.difficultyNote}
                  </p>
                )}

                <textarea
                  readOnly
                  rows={8}
                  value={
                    fallbackLoadingPrompt
                      ? 'Building consolidated prompt and loading background transits...'
                      : fallbackPromptText
                  }
                  className="w-full rounded-md border border-[#D6CEBE] bg-[#F3EFE6]/60 p-3 font-mono text-[11px] leading-relaxed text-[#1C1917]"
                />
              </div>

              {/* Step B: Paste External LLM Output & Create Cache */}
              <div className="space-y-3 border-t border-[#E5DFD3] pt-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wider text-[#1C1917]">
                      2. Paste Output from ChatGPT / Claude / External LLM
                    </h4>
                    <p className="text-xs text-[#57534E]">
                      Paste the complete JSON output returned by the external system (markdown code
                      fences are stripped automatically).
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <label className="text-[11px] font-medium text-[#57534E]">Source:</label>
                    <input
                      type="text"
                      value={fallbackSourceLabel}
                      onChange={(e) => setFallbackSourceLabel(e.target.value)}
                      placeholder="ChatGPT / Claude Web"
                      className="w-32 rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1.5 font-mono text-xs text-[#1C1917]"
                    />
                    <input
                      ref={fallbackFileInputRef}
                      type="file"
                      accept=".json,.txt,application/json,text/plain"
                      onChange={handleFallbackFileUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fallbackFileInputRef.current?.click()}
                      className="inline-flex items-center gap-1 rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1.5 text-xs font-medium text-[#1C1917] hover:bg-[#EBE5D8]"
                    >
                      <FileUp className="w-3.5 h-3.5" />
                      Upload JSON
                    </button>
                  </div>
                </div>

                <textarea
                  rows={9}
                  value={fallbackPastedOutput}
                  onChange={(e) => setFallbackPastedOutput(e.target.value)}
                  placeholder='Paste the full JSON object here starting with "{" and ending with "}"...'
                  className="w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] p-3 font-mono text-[11px] leading-relaxed text-[#1C1917] focus:border-[#9A3412] focus:outline-none"
                />

                <div className="flex flex-wrap items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setFallbackModalOpen(false)}
                    className="rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-4 py-2 text-xs font-medium text-[#57534E] hover:bg-[#EBE5D8]"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    disabled={
                      fallbackImporting ||
                      !fallbackPastedOutput.trim() ||
                      Boolean(fallbackPromptMeta?.alreadyLocked) ||
                      modalTargetLocked
                    }
                    onClick={handleImportFallbackOutput}
                    className="inline-flex items-center gap-2 rounded-md bg-[#9A3412] px-5 py-2 text-xs font-medium text-[#FBF9F5] hover:bg-[#7C2D12] disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {fallbackImporting
                      ? 'Validating & Saving Cache...'
                      : modalTargetLocked || fallbackPromptMeta?.alreadyLocked
                        ? `${fallbackLayer} Target Created & Locked`
                        : `Create ${fallbackLayer} Cache from Fallback Output`}
                  </button>
                </div>
              </div>

              {/* Step C: Verification Receipt after Creation */}
              {fallbackVerification && fallbackVerification.ok && (
                <div className="rounded-md border border-[#14532D]/35 bg-[#14532D]/5 p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-[#14532D]">
                      <Check className="w-4 h-4" />
                      <span>Fallback Cache Created &amp; Verified Successfully</span>
                    </div>
                    <span className="font-mono text-[11px] tabular-nums text-[#14532D]">
                      {(fallbackVerification.bytes / 1024).toFixed(1)} KB saved
                    </span>
                  </div>
                  <p className="text-xs text-[#1C1917]">{fallbackVerification.summaryText}</p>
                  <div className="font-mono text-[11px] text-[#57534E]">
                    File path: <span className="text-[#1C1917]">{fallbackVerification.filePath}</span>
                  </div>
                  {fallbackVerification.warnings.length > 0 && (
                    <ul className="list-disc pl-4 text-xs text-[#9A3412] space-y-0.5">
                      {fallbackVerification.warnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  )}
                  <div className="pt-1 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCompareMode(false);
                        setLedgerViewTab(
                          fallbackVerification.layer === 'MD'
                            ? 'md'
                            : fallbackVerification.layer === 'AD'
                              ? 'ad'
                              : 'pd'
                        );
                        setFallbackModalOpen(false);
                      }}
                      className="rounded border border-[#14532D]/40 bg-[#FBF9F5] px-3 py-1.5 text-xs font-medium text-[#14532D] hover:bg-[#EBE5D8]"
                    >
                      Open Saved Ledger View
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCompareMode(false);
                        setLedgerViewTab('created');
                        setFallbackModalOpen(false);
                      }}
                      className="rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-1.5 text-xs font-medium text-[#1C1917] hover:bg-[#EBE5D8]"
                    >
                      View in Created Caches Directory
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
