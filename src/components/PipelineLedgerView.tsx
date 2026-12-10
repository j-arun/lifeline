import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  Columns2,
  Database,
  Eye,
  FileText,
  Globe,
  Lock,
  Play,
  Sparkles,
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

  // Transit ingestion state (Moon is ALWAYS excluded)
  const [transitMode, setTransitMode] = useState<'sample' | 'rest' | 'raw'>('sample');
  const [transitFromDate, setTransitFromDate] = useState(defaultAd?.startDate || '2026-06-01');
  const [transitToDate, setTransitToDate] = useState(defaultAd?.endDate || '2027-08-31');
  const [rawTransitText, setRawTransitText] = useState('');

  // PD Cache -> 7 Event Ledgers execution scope
  const [pdScope, setPdScope] = useState<'all' | 'single'>('all');
  const [selectedPdIndex, setSelectedPdIndex] = useState<number>(defaultAd?.pds[0]?.index || 1);
  const [activeDomainId, setActiveDomainId] = useState<DomainId>('career');

  // Server cache snapshot
  const [caches, setCaches] = useState<ProfileCachesSnapshot | null>(null);
  const [loadingCaches, setLoadingCaches] = useState(false);
  const [busyStep, setBusyStep] = useState<'transit' | 'md' | 'ad' | 'pd' | null>(null);
  const [batchProgressText, setBatchProgressText] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Separate Ledgers Explorer: MD Cache Ledger | AD Cache Ledger | PD Event Ledgers
  const [ledgerViewTab, setLedgerViewTab] = useState<'md' | 'ad' | 'pd'>('md');
  const [filterPd, setFilterPd] = useState<string>('all');
  const [filterPolarity, setFilterPolarity] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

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

  const adKey = `${mdLord.toLowerCase().replace(/[^a-z0-9]/g, '')}_${adLord
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')}`;
  const currentTransit = caches?.transits.find((t) => t.adKey === adKey) || null;
  const profileLabel = getModelProfileLabel(activeProfile);
  const canGeneratePdLedgers = Boolean(currentMdCache && currentAdCache && currentTransit);

  function handleSelectMd(nextMdLord: string) {
    const nextMd = bundle.dashaMasterTree.mahadashas.find((m) => m.mdLord === nextMdLord);
    setMdLord(nextMdLord);
    if (nextMd?.ads[0]) {
      setAdLord(nextMd.ads[0].adLord);
      setTransitFromDate(nextMd.ads[0].startDate);
      setTransitToDate(nextMd.ads[0].endDate);
      if (nextMd.ads[0].pds[0]) setSelectedPdIndex(nextMd.ads[0].pds[0].index);
    }
  }

  function handleSelectAd(nextAdLord: string) {
    const nextAd = selectedMdObj?.ads.find((a) => a.adLord === nextAdLord);
    setAdLord(nextAdLord);
    if (nextAd) {
      setTransitFromDate(nextAd.startDate);
      setTransitToDate(nextAd.endDate);
      if (nextAd.pds[0]) setSelectedPdIndex(nextAd.pds[0].index);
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

  async function handleIngestTransit() {
    setBusyStep('transit');
    setError(null);
    setStatusMessage(null);
    try {
      const res = await fetch(
        `/api/profiles/${encodeURIComponent(bundle.profile.personId)}/transits/ingest`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mdLord,
            adLord,
            sourceMode: transitMode,
            fromDate: transitFromDate,
            toDate: transitToDate,
            rawTransitText: transitMode === 'raw' ? rawTransitText : undefined,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Transit ingestion failed.');
      await loadCaches();
      setStatusMessage(
        `Non-Moon transit bundle saved for ${mdLord} > ${adLord} (${data.metadata.monthsFound.length} months, Moon stripped by ${data.metadata.compressionRatioPercent}%).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transit ingestion failed.');
    } finally {
      setBusyStep(null);
    }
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
            pdScope,
            pdIndex: pdScope === 'single' ? selectedPdIndex : undefined,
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
        `${profileLabel} PD Event Ledger "${data.ledger.fileName}" saved (${data.ledger.totalTriggers} triggers across ${data.pdsRunNow} PD slice(s), Moon included).`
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
    setBusyStep('pd');
    setError(null);
    setStatusMessage(null);
    let completed = 0;

    try {
      for (let i = 0; i < LIFELINE_DOMAINS.length; i++) {
        const dom = LIFELINE_DOMAINS[i];
        setBatchProgressText(
          `PD Cache generating ${i + 1}/7 Event Ledger: ${dom.name} (${dom.id}.json) via ${profileLabel} (Moon Included)...`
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
              pdScope,
              pdIndex: pdScope === 'single' ? selectedPdIndex : undefined,
            }),
          }
        );
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || `Stopped at ${dom.id}.json (${i + 1}/7).`);
        }
        completed++;
        await loadCaches();
      }
      onRefreshProfiles();
      setLedgerViewTab('pd');
      setStatusMessage(
        `All 7 PD Event Ledgers generated under ${profileLabel} for ${mdLord} > ${adLord} (Moon included).`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message} (${completed}/7 completed before stop.)`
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
            {currentAdCache ? 'Locked ✓' : 'Open'} (No-Moon) · PD Ledgers {adDomainLedgerCount}/7
            (Moon ✓)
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

      {/* Steps 1–3: One-Time MD Cache, Shared Non-Moon Transits, One-Time AD Cache */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Step 1: One-Time MD Cache with MD Dropdown + Age */}
        <section className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] p-5 space-y-4">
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

          <button
            type="button"
            disabled={busyStep !== null || Boolean(currentMdCache)}
            onClick={handleRunMd}
            className={`w-full inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-xs font-medium transition-colors ${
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
        </section>

        {/* Step 2: Shared Non-Moon Transits */}
        <section className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] p-5 space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#1E3A8A]">
                Step 2 · Non-Moon Transits
              </span>
              <h2 className="font-serif text-lg font-semibold text-[#1C1917]">
                Ingest &amp; Strip Moon ({adLord})
              </h2>
            </div>
            <span className="font-mono text-xs text-[#57534E]">
              {currentTransit ? `${currentTransit.monthsFound.length} mo ✓` : 'Pending'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1 p-1 bg-[#EBE5D8] rounded-md">
            {(
              [
                ['sample', 'Sample', Database],
                ['rest', 'REST', Globe],
                ['raw', 'Paste', FileText],
              ] as const
            ).map(([m, lbl, Icon]) => (
              <button
                key={m}
                type="button"
                onClick={() => setTransitMode(m)}
                className={`flex items-center justify-center gap-1 px-2 py-1.5 text-xs font-medium rounded transition-colors ${
                  transitMode === m ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs' : 'text-[#57534E]'
                }`}
              >
                <Icon className="w-3 h-3" />
                {lbl}
              </button>
            ))}
          </div>

          {transitMode === 'rest' && (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={transitFromDate}
                onChange={(e) => setTransitFromDate(e.target.value)}
                placeholder="YYYY-MM-DD"
                className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1.5 font-mono text-xs"
              />
              <input
                type="text"
                value={transitToDate}
                onChange={(e) => setTransitToDate(e.target.value)}
                placeholder="YYYY-MM-DD"
                className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1.5 font-mono text-xs"
              />
            </div>
          )}

          {transitMode === 'raw' && (
            <textarea
              rows={3}
              value={rawTransitText}
              onChange={(e) => setRawTransitText(e.target.value)}
              placeholder="Paste Gochara transit dump..."
              className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] p-2 font-mono text-xs"
            />
          )}

          {currentTransit && (
            <div className="text-[11px] font-mono tabular-nums text-[#57534E]">
              {(currentTransit.rawBytes / 1024).toFixed(1)} KB →{' '}
              {(currentTransit.noMoonBytes / 1024).toFixed(1)} KB (
              {currentTransit.compressionRatioPercent}% Moon stripped)
            </div>
          )}

          <p className="font-mono text-[11px] text-[#57534E]">
            Policy: Moon stripped for AD Cache; full Moon preserved in raw bundle for PD Event
            Ledgers.
          </p>

          <button
            type="button"
            disabled={busyStep !== null}
            onClick={handleIngestTransit}
            className="w-full inline-flex items-center justify-center gap-2 rounded-md border border-[#1E3A8A] bg-[#1E3A8A] px-4 py-2 text-xs font-medium text-[#FBF9F5] hover:bg-[#1E3A8A]/90 disabled:opacity-60 transition-colors"
          >
            {busyStep === 'transit' ? 'Stripping Moon & Saving...' : `Load Transits (${mdLord} > ${adLord})`}
          </button>
        </section>

        {/* Step 3: One-Time AD Cache with AD Dropdown + Age + AD Prompt */}
        <section className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] p-5 space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#9A3412]">
                Step 3 · One-Time AD Cache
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

          <p className="font-mono text-[11px] text-[#57534E]">
            Policy: Moon transits always excluded from AD Cache.
          </p>

          <button
            type="button"
            disabled={busyStep !== null || !currentMdCache || Boolean(currentAdCache)}
            onClick={handleRunAd}
            className={`w-full inline-flex items-center justify-center gap-2 rounded-md px-4 py-2 text-xs font-medium transition-colors ${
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
        </section>
      </div>

      {/* Step 4: PD Cache -> Creates the 7 Event Ledgers (Moon Included, Requires Locked MD + AD) */}
      <section className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] p-6 space-y-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between border-b border-[#E5DFD3] pb-4">
          <div className="space-y-1.5">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#9A3412]">
              Step 4 · PD Cache → Generates Event Ledgers (Moon Included)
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
              <strong className={currentTransit ? 'text-[#14532D]' : 'text-[#9A3412]'}>
                Full Moon Transits {currentTransit ? '✓' : 'Required'}
              </strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <select
              value={pdScope}
              onChange={(e) => setPdScope(e.target.value as 'all' | 'single')}
              className="rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-xs"
            >
              <option value="all">All Overlapping PDs in AD</option>
              <option value="single">Single PD Slice Only</option>
            </select>

            {pdScope === 'single' && (
              <select
                value={selectedPdIndex}
                onChange={(e) => setSelectedPdIndex(Number(e.target.value))}
                className="rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-xs"
              >
                {(selectedAdObj?.pds || []).map((p) => (
                  <option key={p.index} value={p.index}>
                    PD #{p.index}: {p.pdLord}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              disabled={busyStep !== null || !canGeneratePdLedgers}
              onClick={handleRunAllSevenDomains}
              className="inline-flex items-center gap-2 rounded-md bg-[#9A3412] px-4 py-2 text-xs font-medium text-[#FBF9F5] hover:bg-[#7C2D12] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              {busyStep === 'pd' && batchProgressText
                ? 'Running 7 Event Ledgers...'
                : `Generate All 7 Event Ledgers (${profileLabel})`}
            </button>
          </div>
        </div>

        {/* 7 Domain Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {LIFELINE_DOMAINS.map((dom) => {
            const saved = findDomainLedger(activeBucket, dom.id);
            const isActiveDom = activeDomainId === dom.id;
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
                  {saved && <Check className="w-4 h-4 text-[#14532D] shrink-0" />}
                </div>

                <div className="font-mono text-[11px] tabular-nums text-[#57534E]">
                  {saved
                    ? `${saved.totalTriggers} events · ${(saved.bytes / 1024).toFixed(1)} KB`
                    : `${dom.scenarios.length} scenarios · Pending`}
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busyStep !== null || !canGeneratePdLedgers}
                    onClick={() => handleRunSingleDomainLedger(dom.id)}
                    className="rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1 text-[11px] font-medium text-[#1C1917] hover:bg-[#EBE5D8] disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    {saved ? 'Rebuild' : 'Generate'}
                  </button>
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

      {/* THREE SEPARATE LEDGERS: 1) MD Cache Ledger  2) AD Cache Ledger  3) PD Event Ledgers */}
      <div className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] overflow-hidden">
        <div className="border-b border-[#E5DFD3] bg-[#F3EFE6]/70 px-5 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-[#EBE5D8] rounded-md">
            {(
              [
                [
                  'md',
                  `1. MD Cache Ledger (${activeBucket?.mdCaches.length || 0} saved)`,
                ],
                [
                  'ad',
                  `2. AD Cache Ledger (${activeBucket?.adCaches.length || 0} saved)`,
                ],
                [
                  'pd',
                  `3. PD Event Ledger: ${activeDomainId}.json (${currentDomainLedger?.totalTriggers || 0})`,
                ],
              ] as const
            ).map(([t, label]) => (
              <button
                key={t}
                type="button"
                onClick={() => setLedgerViewTab(t)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  ledgerViewTab === t
                    ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {loadingCaches && <span className="text-xs text-[#57534E]">Refreshing...</span>}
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
                    {(activeBucket?.mdCaches || []).length > 0 && (
                      <div className="flex flex-wrap gap-2">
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
                      </div>
                    )}
                  </div>

                  {!currentMdCache ? (
                    <p className="text-sm text-[#57534E]">
                      No {profileLabel} MD Cache ledger exists yet for <strong>{mdLord}</strong>.
                      Select your Mahadasha and Age Bracket in Step 1 above to create it once.
                    </p>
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
                    {(activeBucket?.adCaches || []).length > 0 && (
                      <div className="flex flex-wrap gap-2">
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
                      </div>
                    )}
                  </div>

                  {!currentAdCache ? (
                    <p className="text-sm text-[#57534E]">
                      No {profileLabel} AD Cache ledger exists yet for{' '}
                      <strong>
                        {mdLord} &gt; {adLord}
                      </strong>
                      . Select the AD, Age Bracket, and Prompt in Step 3 above to fire it once.
                    </p>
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
                      <em>Generate</em> in Step 4 above.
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
    </div>
  );
};
