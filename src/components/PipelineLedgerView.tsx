import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Columns2,
  Database,
  FileText,
  Globe,
  Play,
  Sparkles,
} from 'lucide-react';
import {
  LIFELINE_DOMAINS,
  type AdCacheArtifact,
  type DomainId,
  type MdCacheArtifact,
  type ModelProfileId,
  type PdLedgerArtifact,
  type TransitBundleMetadata,
} from '../shared/lifeline';
import type { LoadedProfileBundle } from './NatalAtlasView';

interface ProfileCachesSnapshot {
  transits: TransitBundleMetadata[];
  gemini: {
    mdCaches: MdCacheArtifact[];
    adCaches: AdCacheArtifact[];
    pdLedgers: PdLedgerArtifact[];
  };
  anthropic: {
    mdCaches: MdCacheArtifact[];
    adCaches: AdCacheArtifact[];
    pdLedgers: PdLedgerArtifact[];
  };
}

interface PipelineLedgerViewProps {
  bundle: LoadedProfileBundle;
  onOpenQa: (modelProfile: ModelProfileId, mdLord: string, adLord: string) => void;
  onRefreshProfiles: () => void;
}

export const PipelineLedgerView: React.FC<PipelineLedgerViewProps> = ({
  bundle,
  onOpenQa,
  onRefreshProfiles,
}) => {
  const defaultMd = bundle.dashaMasterTree.mahadashas[3] || bundle.dashaMasterTree.mahadashas[0];
  const defaultAd = defaultMd?.ads[6] || defaultMd?.ads[0];

  const [modelProfile, setModelProfile] = useState<ModelProfileId>('gemini');
  const [compareMode, setCompareMode] = useState(false);

  const [mdLord, setMdLord] = useState(defaultMd?.mdLord || 'Venus');
  const [adLord, setAdLord] = useState(defaultAd?.adLord || 'Saturn');

  // Age brackets live inside MD & AD Cache generation (not onboarding)
  const [mdAgeFrom, setMdAgeFrom] = useState('42');
  const [mdAgeTo, setMdAgeTo] = useState('62');
  const [adAgeFrom, setAdAgeFrom] = useState('48');
  const [adAgeTo, setAdAgeTo] = useState('52');
  const [includeNoMoonInMd, setIncludeNoMoonInMd] = useState(false);
  const [includeNoMoonInAd, setIncludeNoMoonInAd] = useState(true);

  // Transit ingestion state
  const [transitMode, setTransitMode] = useState<'sample' | 'rest' | 'raw'>('sample');
  const [transitFromDate, setTransitFromDate] = useState(defaultAd?.startDate || '2026-06-01');
  const [transitToDate, setTransitToDate] = useState(defaultAd?.endDate || '2027-08-31');
  const [rawTransitText, setRawTransitText] = useState('');

  // PD ledger execution scope
  const [pdScope, setPdScope] = useState<'all' | 'single'>('all');
  const [selectedPdIndex, setSelectedPdIndex] = useState<number>(2);

  // Server cache snapshot
  const [caches, setCaches] = useState<ProfileCachesSnapshot | null>(null);
  const [loadingCaches, setLoadingCaches] = useState(false);
  const [busyStep, setBusyStep] = useState<'transit' | 'md' | 'ad' | 'pd' | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Explorer state
  const [explorerTab, setExplorerTab] = useState<'ledger' | 'md' | 'ad'>('ledger');
  const [filterDomain, setFilterDomain] = useState<'all' | DomainId>('all');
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

  const activeBucket = caches?.[modelProfile];
  const geminiBucket = caches?.gemini;
  const anthropicBucket = caches?.anthropic;

  const findMd = (b: ProfileCachesSnapshot['gemini'] | undefined) =>
    b?.mdCaches.find((m) => m.mdLord.toLowerCase() === mdLord.toLowerCase()) || null;
  const findAd = (b: ProfileCachesSnapshot['gemini'] | undefined) =>
    b?.adCaches.find(
      (a) =>
        a.mdLord.toLowerCase() === mdLord.toLowerCase() &&
        a.adLord.toLowerCase() === adLord.toLowerCase()
    ) || null;
  const findLedger = (b: ProfileCachesSnapshot['gemini'] | undefined) =>
    b?.pdLedgers.find(
      (l) =>
        l.mdLord.toLowerCase() === mdLord.toLowerCase() &&
        l.adLord.toLowerCase() === adLord.toLowerCase()
    ) || null;

  const currentMdCache = findMd(activeBucket);
  const currentAdCache = findAd(activeBucket);
  const currentLedger = findLedger(activeBucket);

  const adKey = `${mdLord.toLowerCase().replace(/[^a-z0-9]/g, '')}_${adLord
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')}`;
  const currentTransit = caches?.transits.find((t) => t.adKey === adKey) || null;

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
        `Transit bundle saved (${data.metadata.monthsFound.length} months, Moon stripped by ${data.metadata.compressionRatioPercent}% for AD macro).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transit ingestion failed.');
    } finally {
      setBusyStep(null);
    }
  }

  async function handleRunMd() {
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
            modelProfile,
            mdLord,
            ageFrom: Number(mdAgeFrom),
            ageTo: Number(mdAgeTo),
            includeNoMoonTransit: includeNoMoonInMd,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'MD Cache execution failed.');
      await loadCaches();
      onRefreshProfiles();
      setExplorerTab('md');
      setStatusMessage(
        `${modelProfile.toUpperCase()} MD Cache generated for ${mdLord} (${data.artifact.modelUsed}).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'MD Cache generation failed.');
    } finally {
      setBusyStep(null);
    }
  }

  async function handleRunAd() {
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
            modelProfile,
            mdLord,
            adLord,
            ageFrom: Number(adAgeFrom),
            ageTo: Number(adAgeTo),
            includeNoMoonTransit: includeNoMoonInAd,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AD Cache execution failed.');
      await loadCaches();
      onRefreshProfiles();
      setExplorerTab('ad');
      setStatusMessage(
        `${modelProfile.toUpperCase()} AD Cache generated for ${mdLord} > ${adLord} (${data.artifact.modelUsed}).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AD Cache generation failed.');
    } finally {
      setBusyStep(null);
    }
  }

  async function handleRunPdLedger() {
    setBusyStep('pd');
    setError(null);
    setStatusMessage(null);
    try {
      const res = await fetch(
        `/api/profiles/${encodeURIComponent(bundle.profile.personId)}/execute/pd-ledger`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            modelProfile,
            mdLord,
            adLord,
            pdScope,
            pdIndex: pdScope === 'single' ? selectedPdIndex : undefined,
          }),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'PD Event Ledger execution failed.');
      await loadCaches();
      onRefreshProfiles();
      setExplorerTab('ledger');
      setStatusMessage(
        `${modelProfile.toUpperCase()} PD Event Ledger updated across ${data.pdsRunNow} PD slice(s): ${data.ledger.totalTriggers} dated triggers ready for Q&A.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PD Event Ledger failed.');
    } finally {
      setBusyStep(null);
    }
  }

  const filteredTriggers = useMemo(() => {
    if (!currentLedger) return [];
    const q = searchQuery.trim().toLowerCase();
    return currentLedger.triggers.filter((t) => {
      if (filterDomain !== 'all' && t.domainId !== filterDomain) return false;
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
  }, [currentLedger, filterDomain, filterPd, filterPolarity, searchQuery]);

  return (
    <div className="mx-auto max-w-[1280px] px-6 py-8 space-y-8">
      {/* Top Workbench Header & Dual-Profile Selector */}
      <div className="border-b border-[#E5DFD3] pb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium tracking-widest uppercase text-[#9A3412]">
            {bundle.profile.personId} · Layers 2–5 Cache Pipeline &amp; Event Ledger
          </p>
          <h1 className="font-serif text-3xl font-semibold text-[#1C1917]">
            Dual-Profile Execution &amp; Event-Trigger Ledger
          </h1>
          <p className="text-sm text-[#57534E] max-w-2xl">
            Run independent <span className="font-mono text-[#1C1917]">Gemini</span> and{' '}
            <span className="font-mono text-[#1C1917]">Anthropic</span> caches for any MD/AD,
            strip Moon transits for multi-year AD macro analysis, and restore full Moon triggers
            across all PDs in the AD.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {/* Dual Profile Switcher */}
          <div className="flex items-center p-1 bg-[#EBE5D8] rounded-md">
            <button
              type="button"
              onClick={() => setModelProfile('gemini')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                modelProfile === 'gemini'
                  ? 'bg-[#FBF9F5] text-[#9A3412] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              Gemini Profile
            </button>
            <button
              type="button"
              onClick={() => setModelProfile('anthropic')}
              className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                modelProfile === 'anthropic'
                  ? 'bg-[#FBF9F5] text-[#1E3A8A] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              Anthropic Profile
            </button>
          </div>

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
            {compareMode ? 'Comparing Gemini vs Anthropic' : 'Compare Profiles'}
          </button>

          {currentLedger && (
            <button
              type="button"
              onClick={() => onOpenQa(modelProfile, mdLord, adLord)}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#9A3412] px-4 py-2 text-xs font-medium text-[#FBF9F5] hover:bg-[#7C2D12] transition-colors whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Query Ledger in Q&amp;A
            </button>
          )}
        </div>
      </div>

      {/* Target MD / AD Selection Bar */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 border border-[#E5DFD3] bg-[#F3EFE6]/50 rounded-lg p-4 items-end">
        <div className="md:col-span-4 space-y-1.5">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
            Target Mahadasha (MD)
          </label>
          <select
            value={mdLord}
            onChange={(e) => {
              const nextMd = bundle.dashaMasterTree.mahadashas.find(
                (m) => m.mdLord === e.target.value
              );
              setMdLord(e.target.value);
              if (nextMd?.ads[0]) {
                setAdLord(nextMd.ads[0].adLord);
                setTransitFromDate(nextMd.ads[0].startDate);
                setTransitToDate(nextMd.ads[0].endDate);
              }
            }}
            className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-xs font-medium text-[#1C1917]"
          >
            {bundle.dashaMasterTree.mahadashas.map((m) => (
              <option key={m.index} value={m.mdLord}>
                MD #{m.index}: {m.mdLord} ({m.startDate}..{m.endDate})
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-5 space-y-1.5">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
            Target Antardasha (AD)
          </label>
          <select
            value={adLord}
            onChange={(e) => {
              const nextAd = selectedMdObj?.ads.find((a) => a.adLord === e.target.value);
              setAdLord(e.target.value);
              if (nextAd) {
                setTransitFromDate(nextAd.startDate);
                setTransitToDate(nextAd.endDate);
                if (nextAd.pds[0]) setSelectedPdIndex(nextAd.pds[0].index);
              }
            }}
            className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-xs font-medium text-[#1C1917]"
          >
            {(selectedMdObj?.ads || []).map((a) => (
              <option key={a.code} value={a.adLord}>
                AD #{a.code}: {a.adLord} ({a.startDate}..{a.endDate} · {a.days}d · {a.pds.length} PDs)
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3 text-xs font-mono tabular-nums text-[#57534E] pb-2">
          <div>
            {modelProfile.toUpperCase()} status:{' '}
            <span className="text-[#1C1917]">
              {currentMdCache ? 'MD ✓' : 'MD —'} · {currentAdCache ? 'AD ✓' : 'AD —'} ·{' '}
              {currentLedger ? `${currentLedger.totalTriggers} Triggers ✓` : 'Ledger —'}
            </span>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-md border border-[#9A3412]/30 bg-[#9A3412]/5 px-4 py-3 text-xs text-[#9A3412]">
          {error}
        </div>
      )}
      {statusMessage && (
        <div className="rounded-md border border-[#14532D]/30 bg-[#14532D]/5 px-4 py-3 text-xs text-[#14532D]">
          {statusMessage}
        </div>
      )}

      {/* 4-Stage Pipeline Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Stage A: Layer 2 MD Cache */}
        <section className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] p-5 space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#9A3412]">
                Step 1 · Layer 2 Cache
              </span>
              <h2 className="font-serif text-lg font-semibold text-[#1C1917]">
                Generate MD Cache ({mdLord})
              </h2>
            </div>
            <span className="font-mono text-xs text-[#57534E]">
              {currentMdCache ? `Cached (${currentMdCache.modelUsed})` : 'Not cached yet'}
            </span>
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
                value={mdAgeFrom}
                onChange={(e) => setMdAgeFrom(e.target.value)}
                className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 font-mono text-xs tabular-nums"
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
                value={mdAgeTo}
                onChange={(e) => setMdAgeTo(e.target.value)}
                className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 font-mono text-xs tabular-nums"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#57534E]">
            <input
              type="checkbox"
              checked={includeNoMoonInMd}
              onChange={(e) => setIncludeNoMoonInMd(e.target.checked)}
              className="rounded border-[#D6CEBE]"
            />
            <span>Include optional Moon-stripped macro overlay if loaded (default off / zero transit)</span>
          </label>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={busyStep !== null}
              onClick={handleRunMd}
              className="inline-flex items-center gap-2 rounded-md bg-[#1C1917] px-4 py-2 text-xs font-medium text-[#FBF9F5] hover:bg-[#1C1917]/85 disabled:opacity-60 transition-colors"
            >
              <Play className="w-3.5 h-3.5" />
              {busyStep === 'md'
                ? `Running ${modelProfile.toUpperCase()}...`
                : `Run ${modelProfile.toUpperCase()} MD Cache`}
            </button>
          </div>
        </section>

        {/* Stage B: Chunked Transit Ingestion & Moon-Stripper */}
        <section className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] p-5 space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#1E3A8A]">
                Step 2 · Shared Ephemeris
              </span>
              <h2 className="font-serif text-lg font-semibold text-[#1C1917]">
                Transit Ingestion (≤12-Mo Chunks &amp; Moon Stripper)
              </h2>
            </div>
            <span className="font-mono text-xs text-[#57534E]">
              {currentTransit ? `${currentTransit.monthsFound.length} mo loaded` : 'Pending'}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#EBE5D8] rounded-md">
            {(
              [
                ['sample', 'Sample 2026–27', Database],
                ['rest', 'Chunked REST', Globe],
                ['raw', 'Paste Raw', FileText],
              ] as const
            ).map(([m, lbl, Icon]) => (
              <button
                key={m}
                type="button"
                onClick={() => setTransitMode(m)}
                className={`flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  transitMode === m ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs' : 'text-[#57534E]'
                }`}
              >
                <Icon className="w-3 h-3" />
                {lbl}
              </button>
            ))}
          </div>

          {transitMode === 'rest' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                  From Date
                </label>
                <input
                  type="text"
                  value={transitFromDate}
                  onChange={(e) => setTransitFromDate(e.target.value)}
                  className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-1.5 font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                  To Date
                </label>
                <input
                  type="text"
                  value={transitToDate}
                  onChange={(e) => setTransitToDate(e.target.value)}
                  className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-1.5 font-mono text-xs"
                />
              </div>
            </div>
          )}

          {transitMode === 'raw' && (
            <textarea
              rows={3}
              value={rawTransitText}
              onChange={(e) => setRawTransitText(e.target.value)}
              placeholder="Paste Gochara transit dump (2026-06-01..2027-08-31)..."
              className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] p-2.5 font-mono text-xs"
            />
          )}

          {currentTransit && (
            <div className="text-xs font-mono tabular-nums text-[#57534E] border-t border-[#E5DFD3] pt-2.5">
              Raw {(currentTransit.rawBytes / 1024).toFixed(1)} KB → No-Moon Macro{' '}
              {(currentTransit.noMoonBytes / 1024).toFixed(1)} KB (
              {currentTransit.compressionRatioPercent}% stripped · {currentTransit.chunkCount} chunk
              {currentTransit.chunkCount === 1 ? '' : 's'})
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              disabled={busyStep !== null}
              onClick={handleIngestTransit}
              className="inline-flex items-center gap-2 rounded-md border border-[#1E3A8A] bg-[#1E3A8A] px-4 py-2 text-xs font-medium text-[#FBF9F5] hover:bg-[#1E3A8A]/90 disabled:opacity-60 transition-colors"
            >
              {busyStep === 'transit' ? 'Processing Transits...' : 'Load & Strip Moon Macro'}
            </button>
          </div>
        </section>

        {/* Stage C: Layer 3 AD Cache */}
        <section className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] p-5 space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#9A3412]">
                Step 3 · Layer 3 Cache
              </span>
              <h2 className="font-serif text-lg font-semibold text-[#1C1917]">
                Generate AD Cache ({mdLord} &gt; {adLord})
              </h2>
            </div>
            <span className="font-mono text-xs text-[#57534E]">
              {currentAdCache ? `Cached (${currentAdCache.modelUsed})` : 'Not cached yet'}
            </span>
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
                value={adAgeFrom}
                onChange={(e) => setAdAgeFrom(e.target.value)}
                className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 font-mono text-xs tabular-nums"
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
                value={adAgeTo}
                onChange={(e) => setAdAgeTo(e.target.value)}
                className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 font-mono text-xs tabular-nums"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#57534E]">
            <input
              type="checkbox"
              checked={includeNoMoonInAd}
              onChange={(e) => setIncludeNoMoonInAd(e.target.checked)}
              className="rounded border-[#D6CEBE]"
            />
            <span>Correlate against Moon-stripped AD macro transit stream</span>
          </label>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={busyStep !== null}
              onClick={handleRunAd}
              className="inline-flex items-center gap-2 rounded-md bg-[#1C1917] px-4 py-2 text-xs font-medium text-[#FBF9F5] hover:bg-[#1C1917]/85 disabled:opacity-60 transition-colors"
            >
              <Play className="w-3.5 h-3.5" />
              {busyStep === 'ad'
                ? `Running ${modelProfile.toUpperCase()}...`
                : `Run ${modelProfile.toUpperCase()} AD Cache`}
            </button>
          </div>
        </section>

        {/* Stage D: Layer 4/5 PD Event-Trigger Ledger */}
        <section className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] p-5 space-y-4">
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#9A3412]">
                Step 4 · Layers 4 &amp; 5 (Moon Restored)
              </span>
              <h2 className="font-serif text-lg font-semibold text-[#1C1917]">
                Build All-PD Event-Trigger Ledger
              </h2>
            </div>
            <span className="font-mono text-xs text-[#57534E]">
              {currentLedger ? `${currentLedger.totalTriggers} triggers` : 'Not generated'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                Execution Scope
              </label>
              <select
                value={pdScope}
                onChange={(e) => setPdScope(e.target.value as 'all' | 'single')}
                className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-xs"
              >
                <option value="all">All Overlapping PDs Across AD</option>
                <option value="single">Single PD Slice (Merge into Ledger)</option>
              </select>
            </div>

            {pdScope === 'single' && (
              <div className="space-y-1">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                  Target PD Slice
                </label>
                <select
                  value={selectedPdIndex}
                  onChange={(e) => setSelectedPdIndex(Number(e.target.value))}
                  className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-xs"
                >
                  {(selectedAdObj?.pds || []).map((p) => (
                    <option key={p.index} value={p.index}>
                      PD #{p.index}: {p.pdLord} ({p.startDate}..{p.endDate})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <p className="text-xs text-[#57534E] leading-relaxed">
            Restores full <span className="font-mono">[LUNAR]</span>, PAR exchanges, and G1–G3 Gate
            hits alongside full PD natal capability (houses ruled, aspected, joined &amp; Vargas).
          </p>

          <div className="flex justify-end">
            <button
              type="button"
              disabled={busyStep !== null}
              onClick={handleRunPdLedger}
              className="inline-flex items-center gap-2 rounded-md bg-[#9A3412] px-4 py-2 text-xs font-medium text-[#FBF9F5] hover:bg-[#7C2D12] disabled:opacity-60 transition-colors"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              {busyStep === 'pd'
                ? `Generating ${modelProfile.toUpperCase()} Ledger...`
                : `Generate ${modelProfile.toUpperCase()} PD Ledger`}
            </button>
          </div>
        </section>
      </div>

      {/* Cache & Side-by-Side Comparison Explorer */}
      <div className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] overflow-hidden">
        <div className="border-b border-[#E5DFD3] bg-[#F3EFE6]/70 px-5 py-3 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-1 p-1 bg-[#EBE5D8] rounded-md">
            {(
              [
                ['ledger', `PD Event-Trigger Ledger (${currentLedger?.totalTriggers || 0})`],
                ['md', `MD 27-Scenario Matrix`],
                ['ad', `AD Unfolding Matrix`],
              ] as const
            ).map(([t, label]) => (
              <button
                key={t}
                type="button"
                onClick={() => setExplorerTab(t)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  explorerTab === t
                    ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {loadingCaches && <span className="text-xs text-[#57534E]">Refreshing caches...</span>}
        </div>

        <div className="p-6">
          {compareMode ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {(['gemini', 'anthropic'] as const).map((prof) => {
                const bucket = prof === 'gemini' ? geminiBucket : anthropicBucket;
                const md = findMd(bucket);
                const ad = findAd(bucket);
                const ledger = findLedger(bucket);

                return (
                  <div key={prof} className="border border-[#E5DFD3] rounded-lg p-4 space-y-4">
                    <div className="flex items-baseline justify-between border-b border-[#E5DFD3] pb-2">
                      <h3
                        className={`font-serif text-lg font-semibold ${
                          prof === 'gemini' ? 'text-[#9A3412]' : 'text-[#1E3A8A]'
                        }`}
                      >
                        {prof === 'gemini' ? 'Gemini Profile' : 'Anthropic Profile'}
                      </h3>
                      <span className="font-mono text-xs text-[#57534E]">
                        {explorerTab === 'ledger'
                          ? ledger
                            ? `${ledger.totalTriggers} triggers (${ledger.modelUsed})`
                            : 'No Ledger'
                          : explorerTab === 'ad'
                            ? ad
                              ? ad.modelUsed
                              : 'No AD Cache'
                            : md
                              ? md.modelUsed
                              : 'No MD Cache'}
                      </span>
                    </div>

                    {explorerTab === 'ledger' && (
                      <div className="space-y-3 max-h-[540px] overflow-auto">
                        {!ledger ? (
                          <p className="text-xs text-[#57534E]">
                            No {prof} PD Event-Trigger Ledger generated yet for {mdLord} &gt; {adLord}.
                          </p>
                        ) : (
                          ledger.triggers.slice(0, 60).map((tr) => (
                            <div
                              key={tr.triggerId}
                              className="border-b border-[#E5DFD3]/70 pb-2.5 space-y-1 text-xs"
                            >
                              <div className="font-mono text-[11px] text-[#57534E]">
                                <span className="text-[#1C1917] font-semibold">
                                  PD #{tr.pdIndex} {tr.pdLord}
                                </span>{' '}
                                · {tr.dateWindow} · {tr.domainId} / {tr.scenarioId} · {tr.polarity}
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

                    {explorerTab === 'ad' && (
                      <div className="space-y-3 max-h-[540px] overflow-auto text-xs">
                        {!ad ? (
                          <p className="text-xs text-[#57534E]">No {prof} AD Cache generated yet.</p>
                        ) : (
                          <>
                            <p className="text-[#1C1917]">
                              <strong>ADCHAMBER:</strong> {ad.adChamber.adLordPlacement} · Axis{' '}
                              {ad.adChamber.mdAdAxis} · {ad.adChamber.netChamberTone}
                            </p>
                            {ad.domains.map((d) => (
                              <div key={d.domainId} className="space-y-1.5 border-t border-[#E5DFD3] pt-2">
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

                    {explorerTab === 'md' && (
                      <div className="space-y-3 max-h-[540px] overflow-auto text-xs">
                        {!md ? (
                          <p className="text-xs text-[#57534E]">No {prof} MD Cache generated yet.</p>
                        ) : (
                          <>
                            <p className="text-[#1C1917]">
                              <strong>{md.mdLord}:</strong> {md.mdLordProfile.macroTheme}
                            </p>
                            {md.domains.map((d) => (
                              <div key={d.domainId} className="space-y-1.5 border-t border-[#E5DFD3] pt-2">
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
              {explorerTab === 'ledger' && (
                <div className="space-y-5">
                  {!currentLedger ? (
                    <p className="text-sm text-[#57534E]">
                      No {modelProfile.toUpperCase()} PD Event-Trigger Ledger saved yet for{' '}
                      <span className="font-mono text-[#1C1917]">
                        {mdLord} &gt; {adLord}
                      </span>
                      . Load transits in Step 2 and run Step 4 above.
                    </p>
                  ) : (
                    <>
                      {/* Processed PDs Strip */}
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                        {currentLedger.pdsProcessed.map((p) => (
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

                      {/* Ledger Filter Controls */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <select
                          value={filterDomain}
                          onChange={(e) => setFilterDomain(e.target.value as 'all' | DomainId)}
                          className="rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-xs"
                        >
                          <option value="all">All 7 Domains</option>
                          {LIFELINE_DOMAINS.map((d) => (
                            <option key={d.id} value={d.id}>
                              {d.name}
                            </option>
                          ))}
                        </select>

                        <select
                          value={filterPd}
                          onChange={(e) => setFilterPd(e.target.value)}
                          className="rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-xs"
                        >
                          <option value="all">All Processed PDs</option>
                          {currentLedger.pdsProcessed.map((p) => (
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

                      {/* Filtered Ledger Rows */}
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
                                <span className="text-[#9A3412]">
                                  {tr.domainId} / {tr.scenarioId}
                                </span>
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

              {explorerTab === 'md' && (
                <div className="space-y-4">
                  {!currentMdCache ? (
                    <p className="text-sm text-[#57534E]">
                      No {modelProfile.toUpperCase()} MD Cache generated yet for {mdLord}.
                    </p>
                  ) : (
                    <>
                      <div className="border border-[#E5DFD3] rounded-md p-4 bg-[#F3EFE6]/45 space-y-1 text-xs">
                        <div className="font-mono text-[#9A3412] font-semibold">
                          {currentMdCache.mdLord} MD ({currentMdCache.mdSpan}) · Age{' '}
                          {currentMdCache.ageBracket.from}–{currentMdCache.ageBracket.to} yrs ·{' '}
                          {currentMdCache.modelUsed}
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
                          <div key={dom.domainId} className="border border-[#E5DFD3] rounded-md p-4 space-y-2.5">
                            <div className="flex items-baseline justify-between">
                              <h3 className="font-serif text-base font-semibold text-[#1C1917]">
                                {dom.domainName}
                              </h3>
                              <span className="font-mono text-xs font-semibold text-[#9A3412]">
                                {dom.baselinePromiseScore}%
                              </span>
                            </div>
                            <div className="space-y-2 text-xs">
                              {dom.scenarios.map((sc) => (
                                <div key={sc.scenarioId} className="border-t border-[#E5DFD3]/70 pt-2">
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

              {explorerTab === 'ad' && (
                <div className="space-y-4">
                  {!currentAdCache ? (
                    <p className="text-sm text-[#57534E]">
                      No {modelProfile.toUpperCase()} AD Cache generated yet for {mdLord} &gt;{' '}
                      {adLord}.
                    </p>
                  ) : (
                    <>
                      <div className="border border-[#E5DFD3] rounded-md p-4 bg-[#F3EFE6]/45 space-y-1.5 text-xs">
                        <div className="font-mono text-[#1E3A8A] font-semibold">
                          {currentAdCache.mdLord} &gt; {currentAdCache.adLord} (
                          {currentAdCache.adSpan}) · Age {currentAdCache.ageBracket.from}–
                          {currentAdCache.ageBracket.to} yrs · {currentAdCache.modelUsed}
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
                          <div key={dom.domainId} className="border border-[#E5DFD3] rounded-md p-4 space-y-2.5">
                            <h3 className="font-serif text-base font-semibold text-[#1C1917] uppercase text-xs tracking-wider">
                              {dom.domainId}
                            </h3>
                            <div className="space-y-2 text-xs">
                              {dom.scenarios.map((sc) => (
                                <div key={sc.scenarioId} className="border-t border-[#E5DFD3]/70 pt-2">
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
            </>
          )}
        </div>
      </div>
    </div>
  );
};
