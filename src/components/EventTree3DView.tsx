import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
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
  const [selectedDomain, setSelectedDomain] = useState<DomainId | 'all'>('all');
  const [selectedMonths, setSelectedMonths] = useState<string[]>([]);
  const [sentimentFilter, setSentimentFilter] = useState<'all' | TreeSentiment>('all');

  const [showNodeNotes, setShowNodeNotes] = useState(true);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [treeIndexOpen, setTreeIndexOpen] = useState(false);

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('overview');
  const [cameraPresetNonce, setCameraPresetNonce] = useState(0);

  const [selectedNode, setSelectedNode] = useState<EventTreeNode | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{
    node: EventTreeNode;
    x: number;
    y: number;
  } | null>(null);

  const fetchLedgers = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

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

  // Keep selectedMonths synchronized with available months when AD window changes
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

  function toggleMonth(monthKey: string) {
    setSelectedNode(null);
    setSelectedMonths((prev) =>
      prev.includes(monthKey) ? prev.filter((m) => m !== monthKey) : [...prev, monthKey].sort()
    );
  }

  function selectContiguousMonths(count: number) {
    setSelectedNode(null);
    const slice = model.months.slice(0, count).map((m) => m.monthKey);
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
    <div className="relative w-full h-[calc(100vh-69px)] min-h-[620px] overflow-hidden bg-[#F3EFE6]">
      {/* Isolated WebGL 3D Viewport */}
      <div className="absolute inset-0">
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
      </div>

      {/* Top-Left Minimal Spec & Legend Overlay (Solid paper surface, no backdrop-blur) */}
      <div className="pointer-events-none absolute top-4 left-4 z-10 max-w-md space-y-2">
        <div
          className="pointer-events-auto rounded-lg border border-[#D6CEBE] px-4 py-3 shadow-xs space-y-2"
          style={{ backgroundColor: 'rgba(251, 249, 245, 0.94)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="font-serif text-lg font-semibold text-[#1C1917] leading-tight">
              3D Event Tree · {bundle.profile.personId}
            </h1>
            {model.adWindows.length > 1 && (
              <select
                value={selectedAdKey}
                onChange={(e) => {
                  setSelectedAdKey(e.target.value);
                  setSelectedMonths([]);
                  setSelectedNode(null);
                }}
                className="rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2 py-1 font-mono text-[11px] text-[#1C1917]"
              >
                <option value="all">All Generated ADs</option>
                {model.adWindows.map((w) => (
                  <option key={w.key} value={w.key}>
                    {w.label}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#57534E] font-mono tabular-nums">
            <span>{visibleMonths.length} mo</span>
            <span aria-hidden="true">·</span>
            <span>{visibleDomains.length} domains</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1 text-[#15803D] font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
              {visibleStats.pos}
            </span>
            <span className="inline-flex items-center gap-1 text-[#B45309] font-semibold">
              <Diamond className="w-3.5 h-3.5 text-[#D97706]" />
              {visibleStats.neu}
            </span>
            <span className="inline-flex items-center gap-1 text-[#B91C1C] font-semibold">
              <AlertTriangle className="w-3.5 h-3.5 text-[#DC2626]" />
              {visibleStats.cau}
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
                No PD Event Ledgers generated yet — showing structural Domain &amp; Month/PD tree
                from Layer 1. Generate Event Ledgers in Pipeline to populate Green, Yellow &amp; Red
                event nodes.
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
        </div>
      </div>

      {/* Top-Right Selected Node Inspector (Appears only when user clicks a 3D node) */}
      {selectedNode && (
        <div
          className="absolute top-4 right-4 z-20 w-[360px] max-w-[calc(100vw-2rem)] rounded-lg border border-[#D6CEBE] p-4 shadow-sm space-y-3"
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

      {/* Chronological Tree Notes Drawer (Optional Toggle from Dock) */}
      {treeIndexOpen && (
        <div
          className="absolute right-4 bottom-36 z-20 w-[400px] max-w-[calc(100vw-2rem)] max-h-[55vh] flex flex-col rounded-lg border border-[#D6CEBE] shadow-sm"
          style={{ backgroundColor: 'rgba(251, 249, 245, 0.97)' }}
        >
          <div className="flex items-center justify-between border-b border-[#E5DFD3] px-4 py-2.5">
            <span className="font-serif text-sm font-semibold text-[#1C1917]">
              Event Tree Notes ({visibleNodes.length})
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
                    {n.domainShortLabel} · {n.pdLabel} · {n.monthLabel} · {n.scenarioId}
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
            {hoverInfo.node.domainShortLabel} · {hoverInfo.node.pdLabel} · {hoverInfo.node.dateWindow}
          </div>
          {hoverInfo.node.transitionTag && (
            <div className="font-mono text-[10px] text-[#15803D]">
              {hoverInfo.node.transitionTag}
            </div>
          )}
        </div>
      )}

      {/* Collapsible Unified Bottom Control Dock */}
      <div
        className="fixed bottom-4 left-1/2 z-20 -translate-x-1/2 w-[min(1060px,95vw)] transition-transform duration-200"
        style={{
          transform: dockCollapsed
            ? 'translate(-50%, calc(100% - 34px))'
            : 'translate(-50%, 0)',
        }}
      >
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-t-md border border-b-0 border-[#D6CEBE] px-3.5 py-1 text-[11px] font-medium text-[#1C1917] hover:bg-[#EBE5D8]"
            style={{ backgroundColor: 'rgba(251, 249, 245, 0.96)' }}
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                Show Controls
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                Hide Controls
              </>
            )}
          </button>
        </div>

        <div
          className="rounded-lg border border-[#D6CEBE] p-3 shadow-sm space-y-2.5"
          style={{ backgroundColor: 'rgba(251, 249, 245, 0.96)' }}
        >
          {/* Row 1: Domains + Polarity + Camera & Labels */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Domain Selector */}
            <div className="flex items-center gap-1 overflow-x-auto p-0.5 bg-[#EBE5D8] rounded-md">
              <button
                type="button"
                onClick={() => {
                  setSelectedDomain('all');
                  setSelectedNode(null);
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors ${
                  selectedDomain === 'all'
                    ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                All 7 Domains
              </button>
              {LIFELINE_DOMAINS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    setSelectedDomain(d.id);
                    setSelectedNode(null);
                  }}
                  className={`px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors ${
                    selectedDomain === d.id
                      ? 'bg-[#9A3412] text-[#FBF9F5] shadow-xs'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  {d.shortLabel}
                </button>
              ))}
            </div>

            {/* Polarity Filter + Camera + Notes Toggle */}
            <div className="flex flex-wrap items-center gap-1.5">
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
                    className={`px-2 py-1 text-[11px] font-medium rounded whitespace-nowrap shrink-0 transition-colors ${
                      sentimentFilter === id
                        ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs'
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
                className="inline-flex items-center gap-1 rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1 text-[11px] font-medium text-[#1C1917] hover:bg-[#EBE5D8] whitespace-nowrap shrink-0"
                title="Reset 3D camera overview"
              >
                <RotateCcw className="w-3 h-3" />
                Overview
              </button>
              <button
                type="button"
                onClick={() => triggerCamera('timeline')}
                className="inline-flex items-center gap-1 rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1 text-[11px] font-medium text-[#1C1917] hover:bg-[#EBE5D8] whitespace-nowrap shrink-0"
              >
                <Compass className="w-3 h-3" />
                Timeline
              </button>
              <button
                type="button"
                onClick={() => setShowNodeNotes((v) => !v)}
                className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 ${
                  showNodeNotes
                    ? 'border-[#1C1917] bg-[#1C1917] text-[#FBF9F5]'
                    : 'border-[#D6CEBE] bg-[#FBF9F5] text-[#1C1917] hover:bg-[#EBE5D8]'
                }`}
              >
                {showNodeNotes ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                Notes
              </button>
              <button
                type="button"
                onClick={() => setTreeIndexOpen((v) => !v)}
                className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 ${
                  treeIndexOpen
                    ? 'border-[#9A3412] bg-[#9A3412] text-[#FBF9F5]'
                    : 'border-[#D6CEBE] bg-[#FBF9F5] text-[#1C1917] hover:bg-[#EBE5D8]'
                }`}
              >
                <ListTree className="w-3 h-3" />
                List ({visibleNodes.length})
              </button>
            </div>
          </div>

          {/* Row 2: Month Filter Across PDs (Select 1, 2, 3+ months or All) */}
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
            {model.months.length > 3 && (
              <button
                type="button"
                onClick={() => selectContiguousMonths(3)}
                className="px-2 py-1 rounded border border-[#D6CEBE] bg-[#F3EFE6] text-[11px] font-mono text-[#1E3A8A] hover:bg-[#EBE5D8] whitespace-nowrap shrink-0"
              >
                First 3 Mo
              </button>
            )}
            <div className="flex items-center gap-1">
              {model.months.map((m) => {
                const isActive = activeMonthSet ? activeMonthSet.has(m.monthKey) : false;
                const pdShort =
                  m.pdIndices.length > 0
                    ? `PD#${m.pdIndices.join(',')}`
                    : '';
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
      </div>
    </div>
  );
};
