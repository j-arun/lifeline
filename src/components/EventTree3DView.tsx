import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Compass,
  Diamond,
  Eye,
  EyeOff,
  ListTree,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  LIFELINE_DOMAINS,
  type AdCacheArtifact,
  type DomainId,
  type MdCacheArtifact,
  type PdDomainLedgerArtifact,
} from '../shared/lifeline';
import type { LoadedProfileBundle } from './NatalAtlasView';
import { EventTreeCanvas, type CameraPreset } from './EventTreeCanvas';
import {
  buildEventTreeModel,
  type EventTreeNode,
  type TreeSentiment,
} from '../utils/eventTreeBuilder';

interface ProfileCachesResponse {
  gemini?: {
    mdCaches: MdCacheArtifact[];
    adCaches: AdCacheArtifact[];
    domainLedgers: PdDomainLedgerArtifact[];
  };
}

interface EventTree3DViewProps {
  bundle: LoadedProfileBundle;
  onOpenPipeline: () => void;
  onOpenQa: (mdLord: string, adLord: string, domainId?: DomainId) => void;
}

function SentimentBadge({
  sentiment,
  compact = false,
}: {
  sentiment: TreeSentiment;
  compact?: boolean;
}) {
  if (sentiment === 'positive') {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#15803D] whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
        {!compact && 'Positive'}
      </span>
    );
  }
  if (sentiment === 'caution') {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#B91C1C] whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
        {!compact && 'Caution / Friction'}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#B45309] whitespace-nowrap">
      <Diamond className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
      {!compact && 'In-Between'}
    </span>
  );
}

export const EventTree3DView: React.FC<EventTree3DViewProps> = ({
  bundle,
  onOpenPipeline,
  onOpenQa,
}) => {
  const [domainLedgers, setDomainLedgers] = useState<PdDomainLedgerArtifact[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedAdKey, setSelectedAdKey] = useState<string>('all');
  // Default to a single domain (Career) for crisp per-domain tree visibility
  const [selectedDomain, setSelectedDomain] = useState<DomainId | 'all'>('career');
  const [selectedMonths, setSelectedMonths] = useState<string[]>([]);
  const [sentimentFilter, setSentimentFilter] = useState<'all' | TreeSentiment>('all');

  const [showNodeNotes, setShowNodeNotes] = useState(true);
  const [treeIndexOpen, setTreeIndexOpen] = useState(false);

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [cameraPresetNonce, setCameraPresetNonce] = useState(0);

  const [selectedNode, setSelectedNode] = useState<EventTreeNode | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{
    node: EventTreeNode;
    x: number;
    y: number;
  } | null>(null);

  const didAutoPickDomainRef = useRef(false);

  const fetchLedgers = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    didAutoPickDomainRef.current = false;
    try {
      const res = await fetch(
        `/api/profiles/${encodeURIComponent(bundle.profile.personId)}/caches`
      );
      const data = (await res.json()) as ProfileCachesResponse & { error?: string };
      if (!res.ok) throw new Error(data.error || 'Failed to load Event Ledgers.');
      setDomainLedgers(data.gemini?.domainLedgers || []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Could not load Event Ledgers.');
    } finally {
      setLoading(false);
    }
  }, [bundle.profile.personId]);

  useEffect(() => {
    fetchLedgers();
  }, [fetchLedgers]);

  const model = useMemo(
    () =>
      buildEventTreeModel({
        personId: bundle.profile.personId,
        domainLedgers,
        dashaTree: bundle.dashaMasterTree,
        houseStrength: bundle.houseStrengthAndStars,
        selectedAdKey,
      }),
    [bundle, domainLedgers, selectedAdKey]
  );

  // After ledgers load, if 'career' has 0 nodes while another domain has nodes, switch once to that populated domain
  useEffect(() => {
    if (loading || didAutoPickDomainRef.current || !model.hasRealLedgers) return;
    didAutoPickDomainRef.current = true;
    const careerDom = model.domains.find((d) => d.domainId === 'career');
    if (careerDom && careerDom.nodes.length > 0) return;
    const firstPopulated = model.domains.find((d) => d.nodes.length > 0);
    if (firstPopulated) {
      setSelectedDomain(firstPopulated.domainId);
    }
  }, [loading, model]);

  // Synchronize selectedMonths with available months when AD window changes
  const activeMonthSet = useMemo(() => {
    if (selectedMonths.length === 0) return null; // null = All months
    const validKeys = new Set(model.months.map((m) => m.monthKey));
    const filtered = selectedMonths.filter((k) => validKeys.has(k));
    return filtered.length > 0 ? new Set(filtered) : null;
  }, [selectedMonths, model.months]);

  const visibleMonths = useMemo(() => {
    if (!activeMonthSet) return model.months;
    return model.months.filter((m) => activeMonthSet.has(m.monthKey));
  }, [model.months, activeMonthSet]);

  const visibleDomains = useMemo(() => {
    if (selectedDomain === 'all') return model.domains;
    return model.domains.filter((d) => d.domainId === selectedDomain);
  }, [model.domains, selectedDomain]);

  const visibleNodes = useMemo(() => {
    return model.allNodes.filter((n) => {
      if (selectedDomain !== 'all' && n.domainId !== selectedDomain) return false;
      if (activeMonthSet && !activeMonthSet.has(n.monthKey)) return false;
      if (sentimentFilter !== 'all' && n.sentiment !== sentimentFilter) return false;
      return true;
    });
  }, [model.allNodes, selectedDomain, activeMonthSet, sentimentFilter]);

  const visibleStats = useMemo(() => {
    let pos = 0;
    let neu = 0;
    let cau = 0;
    for (const n of visibleNodes) {
      if (n.sentiment === 'positive') pos++;
      else if (n.sentiment === 'caution') cau++;
      else neu++;
    }
    return { pos, neu, cau, total: visibleNodes.length };
  }, [visibleNodes]);

  const activeDomainObj = useMemo(
    () =>
      selectedDomain === 'all'
        ? null
        : model.domains.find((d) => d.domainId === selectedDomain) || null,
    [model.domains, selectedDomain]
  );

  function toggleMonth(monthKey: string) {
    setSelectedNode(null);
    setSelectedMonths((prev) =>
      prev.includes(monthKey) ? prev.filter((m) => m !== monthKey) : [...prev, monthKey].sort()
    );
  }

  function selectContiguousMonths(startIdx: number, count: number) {
    setSelectedNode(null);
    const slice = model.months.slice(startIdx, startIdx + count).map((m) => m.monthKey);
    setSelectedMonths(slice);
  }

  function triggerCamera(preset: CameraPreset) {
    setCameraPreset(preset);
    setCameraPresetNonce((n) => n + 1);
  }

  const handleHoverNode = useCallback(
    (node: EventTreeNode | null, screenPos?: { x: number; y: number }) => {
      if (!node || !screenPos) {
        setHoverInfo(null);
        return;
      }
      setHoverInfo({ node, x: screenPos.x, y: screenPos.y });
    },
    []
  );

  return (
    <div className="flex flex-col w-full h-[calc(100vh-69px)] min-h-[640px] bg-[#F3EFE6]">
      {/* Dedicated Top Investigation Toolbar (Unobstructed 3D Canvas Below) */}
      <div className="shrink-0 border-b border-[#E5DFD3] bg-[#FBF9F5] px-5 py-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Left: Domain Dropdown + Timeline Dropdown */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <label
                htmlFor="tree-domain-select"
                className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#57534E] whitespace-nowrap"
              >
                Domain:
              </label>
              <select
                id="tree-domain-select"
                value={selectedDomain}
                onChange={(e) => {
                  setSelectedDomain(e.target.value as DomainId | 'all');
                  setSelectedNode(null);
                  setCameraPreset('overview');
                  setCameraPresetNonce((n) => n + 1);
                }}
                className="rounded-md border border-[#9A3412]/40 bg-[#FBF9F5] px-3 py-1.5 text-xs font-semibold text-[#1C1917] shadow-2xs focus:outline-none focus:border-[#9A3412]"
              >
                {LIFELINE_DOMAINS.map((d) => {
                  const domStats = model.domains.find((m) => m.domainId === d.id);
                  const count = domStats?.nodes.length ?? 0;
                  return (
                    <option key={d.id} value={d.id}>
                      {d.name} ({count} events)
                    </option>
                  );
                })}
                <option value="all">All 7 Domains (Overview · {model.allNodes.length} events)</option>
              </select>
            </div>

            {model.adWindows.length > 0 && (
              <div className="flex items-center gap-2">
                <label
                  htmlFor="tree-ad-select"
                  className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#57534E] whitespace-nowrap"
                >
                  Timeline:
                </label>
                <select
                  id="tree-ad-select"
                  value={selectedAdKey}
                  onChange={(e) => {
                    setSelectedAdKey(e.target.value);
                    setSelectedMonths([]);
                    setSelectedNode(null);
                    setCameraPreset('overview');
                    setCameraPresetNonce((n) => n + 1);
                  }}
                  className="rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1.5 font-mono text-xs text-[#1C1917] focus:outline-none focus:border-[#1C1917]"
                >
                  {model.adWindows.length > 1 && (
                    <option value="all">All Generated ADs ({model.adWindows.length})</option>
                  )}
                  {model.adWindows.map((w) => (
                    <option key={w.key} value={w.key}>
                      {w.label} ({w.span})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Right: Polarity Filter + Camera Presets + Notes + List Drawer */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-0.5 p-0.5 bg-[#EBE5D8] rounded-md">
              {(
                [
                  ['all', 'All'],
                  ['positive', '✓ Green'],
                  ['neutral', '◆ Yellow'],
                  ['caution', '! Red'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setSentimentFilter(id);
                    setSelectedNode(null);
                  }}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded whitespace-nowrap shrink-0 transition-colors ${
                    sentimentFilter === id
                      ? 'bg-[#FBF9F5] text-[#1C1917] shadow-2xs'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => triggerCamera('overview')}
              className="inline-flex items-center gap-1 rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1.5 text-[11px] font-medium text-[#1C1917] hover:bg-[#EBE5D8] whitespace-nowrap shrink-0"
              title="Fit entire tree cleanly in view"
            >
              <RotateCcw className="w-3 h-3" />
              Reset View
            </button>
            <button
              type="button"
              onClick={() => triggerCamera('timeline')}
              className="inline-flex items-center gap-1 rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1.5 text-[11px] font-medium text-[#1C1917] hover:bg-[#EBE5D8] whitespace-nowrap shrink-0"
            >
              <Compass className="w-3 h-3" />
              Front
            </button>
            <button
              type="button"
              onClick={() => setShowNodeNotes((v) => !v)}
              className={`inline-flex items-center gap-1 rounded border px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 ${
                showNodeNotes
                  ? 'border-[#1C1917] bg-[#1C1917] text-[#FBF9F5]'
                  : 'border-[#D6CEBE] bg-[#FBF9F5] text-[#1C1917] hover:bg-[#EBE5D8]'
              }`}
            >
              {showNodeNotes ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              Tree Notes
            </button>
            <button
              type="button"
              onClick={() => setTreeIndexOpen((v) => !v)}
              className={`inline-flex items-center gap-1 rounded border px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 ${
                treeIndexOpen
                  ? 'border-[#9A3412] bg-[#9A3412] text-[#FBF9F5]'
                  : 'border-[#D6CEBE] bg-[#FBF9F5] text-[#1C1917] hover:bg-[#EBE5D8]'
              }`}
            >
              <ListTree className="w-3 h-3" />
              Event List ({visibleNodes.length})
            </button>
          </div>
        </div>

        {/* Row 2: Month & PD Timeline Filter Strip (Choose 1, 2, 3, or All Months) */}
        <div className="flex items-center gap-2 border-t border-[#E5DFD3] pt-2 overflow-x-auto">
          <span className="font-mono text-[11px] font-semibold text-[#57534E] whitespace-nowrap shrink-0">
            Months &amp; PDs:
          </span>
          <button
            type="button"
            onClick={() => {
              setSelectedMonths([]);
              setSelectedNode(null);
            }}
            className={`px-2.5 py-1 rounded text-[11px] font-mono font-medium whitespace-nowrap shrink-0 transition-colors ${
              !activeMonthSet
                ? 'bg-[#1C1917] text-[#FBF9F5]'
                : 'border border-[#D6CEBE] bg-[#FBF9F5] text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            All ({model.months.length})
          </button>
          {model.months.length >= 2 && (
            <button
              type="button"
              onClick={() => selectContiguousMonths(0, 2)}
              className="px-2 py-1 rounded border border-[#D6CEBE] bg-[#F3EFE6] text-[11px] font-mono text-[#1E3A8A] hover:bg-[#EBE5D8] whitespace-nowrap shrink-0"
            >
              First 2 Mo
            </button>
          )}
          {model.months.length >= 3 && (
            <button
              type="button"
              onClick={() => selectContiguousMonths(0, 3)}
              className="px-2 py-1 rounded border border-[#D6CEBE] bg-[#F3EFE6] text-[11px] font-mono text-[#1E3A8A] hover:bg-[#EBE5D8] whitespace-nowrap shrink-0"
            >
              First 3 Mo
            </button>
          )}
          <div className="flex items-center gap-1">
            {model.months.map((m) => {
              const isActive = activeMonthSet ? activeMonthSet.has(m.monthKey) : false;
              const pdShort =
                m.pdIndices.length > 0 ? `PD#${m.pdIndices.join(',')}` : '';
              return (
                <button
                  key={m.monthKey}
                  type="button"
                  onClick={() => toggleMonth(m.monthKey)}
                  title={`${m.fullLabel} · ${m.primaryPdLabel}`}
                  className={`px-2 py-1 rounded text-[11px] font-mono whitespace-nowrap shrink-0 transition-colors ${
                    isActive
                      ? 'bg-[#9A3412] text-[#FBF9F5]'
                      : 'border border-[#D6CEBE] bg-[#FBF9F5] text-[#1C1917] hover:bg-[#EBE5D8]'
                  }`}
                >
                  {m.shortLabel}
                  {pdShort ? ` · ${pdShort}` : ''}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main 3D Viewport Area */}
      <div className="relative flex-1 min-h-0 overflow-hidden">
        <EventTreeCanvas
          model={model}
          visibleDomains={visibleDomains}
          visibleMonths={visibleMonths}
          visibleNodes={visibleNodes}
          selectedNodeId={selectedNode?.id || null}
          showNodeNotes={showNodeNotes}
          cameraPreset={cameraPreset}
          cameraPresetNonce={cameraPresetNonce}
          onSelectNode={setSelectedNode}
          onHoverNode={handleHoverNode}
        />

        {/* Compact Top-Left Domain & Legend Pill (Minimal, Non-Obstructive) */}
        <div className="pointer-events-none absolute top-3 left-3 z-10 max-w-sm space-y-2">
          <div
            className="pointer-events-auto rounded-md border border-[#D6CEBE] px-3.5 py-2.5 shadow-xs space-y-1.5"
            style={{ backgroundColor: 'rgba(251, 249, 245, 0.94)' }}
          >
            <div className="flex items-center gap-2 font-serif text-sm font-semibold text-[#1C1917]">
              <span>
                {activeDomainObj ? activeDomainObj.domainName : 'All 7 Domains'}
              </span>
              <span className="font-mono text-[11px] font-normal text-[#57534E]">
                · {visibleMonths.length} mo
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums">
              <span className="inline-flex items-center gap-1 text-[#15803D] font-semibold">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
                {visibleStats.pos} Positive
              </span>
              <span className="inline-flex items-center gap-1 text-[#B45309] font-semibold">
                <Diamond className="w-3.5 h-3.5 text-[#D97706]" />
                {visibleStats.neu} Mixed
              </span>
              <span className="inline-flex items-center gap-1 text-[#B91C1C] font-semibold">
                <AlertTriangle className="w-3.5 h-3.5 text-[#DC2626]" />
                {visibleStats.cau} Caution
              </span>
            </div>

            {loading && (
              <p className="text-[11px] font-mono text-[#57534E]">Loading Event Ledgers...</p>
            )}
            {loadError && (
              <p className="text-[11px] text-[#B91C1C]">{loadError}</p>
            )}

            {!loading && !model.hasRealLedgers && (
              <div className="border-t border-[#E5DFD3] pt-2 space-y-2">
                <p className="text-xs text-[#57534E] leading-relaxed">
                  No PD Event Ledgers generated yet — showing the structural Month/PD branch
                  skeleton for {activeDomainObj?.shortLabel || 'this domain'}. Generate Event
                  Ledgers in Pipeline to populate Green, Yellow &amp; Red event nodes.
                </p>
                <button
                  type="button"
                  onClick={onOpenPipeline}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#9A3412] px-3 py-1.5 text-xs font-medium text-[#FBF9F5] hover:bg-[#7C2D12] transition-colors whitespace-nowrap"
                >
                  Open Pipeline &amp; Ledgers
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {!loading && model.hasRealLedgers && visibleNodes.length === 0 && (
              <div className="border-t border-[#E5DFD3] pt-2 space-y-1.5">
                <p className="text-xs text-[#57534E]">
                  No event triggers in this selection. Switch Domain above or clear Month/Polarity
                  filters.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedMonths([]);
                    setSentimentFilter('all');
                  }}
                  className="rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1 text-[11px] font-medium text-[#1C1917] hover:bg-[#EBE5D8]"
                >
                  Show All Months &amp; Polarities
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Top-Right Selected Node Inspector */}
        {selectedNode && (
          <div
            className="absolute top-3 right-3 z-20 w-[360px] max-w-[calc(100vw-1.5rem)] rounded-lg border border-[#D6CEBE] p-4 shadow-sm space-y-3"
            style={{ backgroundColor: 'rgba(251, 249, 245, 0.96)' }}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <SentimentBadge sentiment={selectedNode.sentiment} />
                <h2 className="font-serif text-base font-semibold text-[#1C1917] leading-snug">
                  {selectedNode.treeNote}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNode(null)}
                className="rounded p-1 text-[#57534E] hover:bg-[#EBE5D8] hover:text-[#1C1917]"
                aria-label="Close node details"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] text-[#57534E]">
              <span className="font-semibold text-[#9A3412]">{selectedNode.domainName}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#1C1917]">{selectedNode.pdLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{selectedNode.dateWindow}</span>
            </div>

            {selectedNode.transitionTag && (
              <div className="rounded border border-[#D6CEBE] bg-[#F3EFE6] px-2.5 py-1.5 font-mono text-[11px] text-[#1C1917]">
                Chain Arc: <strong>{selectedNode.transitionTag}</strong>
              </div>
            )}

            <div className="space-y-1 text-xs">
              <div className="font-mono text-[11px] text-[#1E3A8A]">
                {selectedNode.scenarioId} · {selectedNode.corridorId}
              </div>
              <div className="font-mono text-[11px] text-[#57534E]">
                {selectedNode.primaryTrigger} · {selectedNode.lunarContext}
              </div>
              <p className="pt-1 text-[#1C1917] leading-relaxed max-h-36 overflow-y-auto">
                {selectedNode.eventDescription}
              </p>
            </div>

            <div className="pt-1 flex items-center justify-between gap-2 border-t border-[#E5DFD3]">
              <span className="font-mono text-[11px] text-[#57534E]">
                {selectedNode.mdLord} &gt; {selectedNode.adLord}
              </span>
              <button
                type="button"
                onClick={() =>
                  onOpenQa(selectedNode.mdLord, selectedNode.adLord, selectedNode.domainId)
                }
                className="inline-flex items-center gap-1.5 rounded bg-[#1C1917] px-3 py-1.5 text-xs font-medium text-[#FBF9F5] hover:bg-[#1C1917]/85 whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Ask in Q&amp;A
              </button>
            </div>
          </div>
        )}

        {/* Chronological Tree Notes Drawer */}
        {treeIndexOpen && (
          <div
            className="absolute right-3 bottom-3 z-20 w-[380px] max-w-[calc(100vw-1.5rem)] max-h-[60%] flex flex-col rounded-lg border border-[#D6CEBE] shadow-sm"
            style={{ backgroundColor: 'rgba(251, 249, 245, 0.97)' }}
          >
            <div className="flex items-center justify-between border-b border-[#E5DFD3] px-4 py-2.5">
              <span className="font-serif text-sm font-semibold text-[#1C1917]">
                {activeDomainObj ? `${activeDomainObj.shortLabel} Notes` : 'All Event Notes'} (
                {visibleNodes.length})
              </span>
              <button
                type="button"
                onClick={() => setTreeIndexOpen(false)}
                className="rounded p-1 text-[#57534E] hover:bg-[#EBE5D8]"
                aria-label="Close tree notes list"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="overflow-y-auto divide-y divide-[#E5DFD3] p-2">
              {visibleNodes.length === 0 ? (
                <p className="p-4 text-xs text-[#57534E] text-center">
                  No event nodes match the current domain / month / polarity filter.
                </p>
              ) : (
                visibleNodes.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => setSelectedNode(n)}
                    className={`w-full text-left p-2.5 rounded transition-colors hover:bg-[#F3EFE6] space-y-1 ${
                      selectedNode?.id === n.id ? 'bg-[#EBE5D8]' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#1C1917]">{n.treeNote}</span>
                      <SentimentBadge sentiment={n.sentiment} compact />
                    </div>
                    <div className="font-mono text-[10px] text-[#57534E]">
                      {n.pdLabel} · {n.monthLabel} · {n.scenarioId}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        {/* Lightweight Hover Tooltip */}
        {hoverInfo && (!selectedNode || selectedNode.id !== hoverInfo.node.id) && (
          <div
            className="pointer-events-none fixed z-30 max-w-xs rounded-md border border-[#1C1917]/20 px-3 py-2 shadow-sm space-y-0.5"
            style={{
              left: Math.min(window.innerWidth - 280, hoverInfo.x + 14),
              top: Math.max(16, hoverInfo.y - 16),
              backgroundColor: 'rgba(251, 249, 245, 0.97)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#1C1917]">{hoverInfo.node.treeNote}</span>
              <SentimentBadge sentiment={hoverInfo.node.sentiment} compact />
            </div>
            <div className="font-mono text-[10px] text-[#57534E]">
              {hoverInfo.node.domainShortLabel} · {hoverInfo.node.pdLabel} ·{' '}
              {hoverInfo.node.dateWindow}
            </div>
            {hoverInfo.node.transitionTag && (
              <div className="font-mono text-[10px] text-[#15803D]">
                {hoverInfo.node.transitionTag}
              </div>
            )}
          </div>
        )}

        {/* Bottom-Left Subtle Navigation Hint */}
        <div
          className="pointer-events-none absolute bottom-3 left-3 z-10 rounded border border-[#D6CEBE] px-2.5 py-1 font-mono text-[11px] text-[#57534E]"
          style={{ backgroundColor: 'rgba(251, 249, 245, 0.9)' }}
        >
          Drag to orbit · Scroll to zoom · Click any Green / Yellow / Red node to inspect
        </div>
      </div>
    </div>
  );
};
