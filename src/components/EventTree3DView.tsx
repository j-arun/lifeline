import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Diamond,
  GitBranch,
  Sparkles,
} from 'lucide-react';
import {
  LIFELINE_DOMAINS,
  type AdCacheArtifact,
  type DomainId,
  type MdCacheArtifact,
  type PdDomainLedgerArtifact,
} from '../shared/lifeline';
import type { LoadedProfileBundle } from './NatalAtlasView';
import {
  buildEventTreeModel,
  type DomainTreeBranch,
  type EventTreeNode,
  type TreeMonthSlot,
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

const DOMAIN_ACCENT_STYLES: Record<
  DomainId,
  { border: string; badgeBg: string; badgeText: string }
> = {
  career: {
    border: 'border-l-[#9A3412]',
    badgeBg: 'bg-[#9A3412]/10',
    badgeText: 'text-[#9A3412]',
  },
  finance: {
    border: 'border-l-[#15803D]',
    badgeBg: 'bg-[#15803D]/10',
    badgeText: 'text-[#15803D]',
  },
  relationships: {
    border: 'border-l-[#BE123C]',
    badgeBg: 'bg-[#BE123C]/10',
    badgeText: 'text-[#BE123C]',
  },
  family: {
    border: 'border-l-[#B45309]',
    badgeBg: 'bg-[#B45309]/10',
    badgeText: 'text-[#B45309]',
  },
  property_legal: {
    border: 'border-l-[#1E3A8A]',
    badgeBg: 'bg-[#1E3A8A]/10',
    badgeText: 'text-[#1E3A8A]',
  },
  education_growth: {
    border: 'border-l-[#0F766E]',
    badgeBg: 'bg-[#0F766E]/10',
    badgeText: 'text-[#0F766E]',
  },
  health: {
    border: 'border-l-[#4D7C0F]',
    badgeBg: 'bg-[#4D7C0F]/10',
    badgeText: 'text-[#4D7C0F]',
  },
};

function SentimentOrbIcon({ sentiment }: { sentiment: TreeSentiment }) {
  if (sentiment === 'positive') {
    return (
      <span
        title="Positive / Supportive"
        className="inline-flex items-center justify-center w-6 h-6 rounded-full shrink-0 text-white shadow-[inset_0_1px_2px_rgba(255,255,255,0.45),0_2px_4px_rgba(21,128,61,0.35)] border border-[#15803D]"
        style={{
          background: 'radial-gradient(circle at 32% 28%, #4ADE80 0%, #16A34A 60%, #15803D 100%)',
        }}
      >
        <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.4]" />
      </span>
    );
  }
  if (sentiment === 'caution') {
    return (
      <span
        title="Caution / Friction"
        className="inline-flex items-center justify-center w-6 h-6 rounded-full shrink-0 text-white shadow-[inset_0_1px_2px_rgba(255,255,255,0.4),0_2px_4px_rgba(185,28,28,0.35)] border border-[#B91C1C]"
        style={{
          background: 'radial-gradient(circle at 32% 28%, #F87171 0%, #DC2626 60%, #991B1B 100%)',
        }}
      >
        <AlertTriangle className="w-3.5 h-3.5 stroke-[2.4]" />
      </span>
    );
  }
  return (
    <span
      title="In-Between / Mixed"
      className="inline-flex items-center justify-center w-6 h-6 rounded-full shrink-0 text-white shadow-[inset_0_1px_2px_rgba(255,255,255,0.45),0_2px_4px_rgba(180,83,9,0.35)] border border-[#B45309]"
      style={{
        background: 'radial-gradient(circle at 32% 28%, #FCD34D 0%, #D97706 62%, #B45309 100%)',
      }}
    >
      <Diamond className="w-3.5 h-3.5 stroke-[2.4]" />
    </span>
  );
}

function SentimentSummaryCounts({
  pos,
  neu,
  cau,
}: {
  pos: number;
  neu: number;
  cau: number;
}) {
  return (
    <span className="inline-flex items-center gap-2 font-mono text-[11px] tabular-nums">
      <span className="inline-flex items-center gap-1 text-[#15803D] font-semibold">
        <span className="w-2 h-2 rounded-full bg-[#16A34A]" />
        {pos}
      </span>
      <span className="inline-flex items-center gap-1 text-[#B45309] font-semibold">
        <span className="w-2 h-2 rounded-full bg-[#D97706]" />
        {neu}
      </span>
      <span className="inline-flex items-center gap-1 text-[#B91C1C] font-semibold">
        <span className="w-2 h-2 rounded-full bg-[#DC2626]" />
        {cau}
      </span>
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
  const [selectedDomain, setSelectedDomain] = useState<DomainId | 'all'>('career');
  const [selectedMonths, setSelectedMonths] = useState<string[]>([]);
  const [sentimentFilter, setSentimentFilter] = useState<'all' | TreeSentiment>('all');

  // Expandable/collapsible state sets
  const [collapsedDomains, setCollapsedDomains] = useState<Record<string, boolean>>({});
  const [expandedMonths, setExpandedMonths] = useState<Record<string, boolean>>({});
  const [expandedEvents, setExpandedEvents] = useState<Record<string, boolean>>({});

  const didAutoPickDomainRef = useRef(false);
  const didInitMonthsRef = useRef(false);

  const fetchLedgers = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    didAutoPickDomainRef.current = false;
    didInitMonthsRef.current = false;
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

  // Auto-select the first populated domain if 'career' has 0 triggers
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

  const activeMonthSet = useMemo(() => {
    if (selectedMonths.length === 0) return null;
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

  // Expand all visible months automatically on initial load or when switching domain
  useEffect(() => {
    if (visibleMonths.length === 0) return;
    if (didInitMonthsRef.current) return;
    didInitMonthsRef.current = true;
    const next: Record<string, boolean> = {};
    visibleDomains.forEach((d) => {
      visibleMonths.forEach((m) => {
        next[`${d.domainId}::${m.monthKey}`] = true;
      });
    });
    setExpandedMonths(next);
  }, [visibleDomains, visibleMonths]);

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

  function getMonthBranchKey(domainId: DomainId, monthKey: string): string {
    return `${domainId}::${monthKey}`;
  }

  function isMonthExpanded(domainId: DomainId, monthKey: string): boolean {
    const key = getMonthBranchKey(domainId, monthKey);
    return expandedMonths[key] ?? true;
  }

  function toggleMonthNode(domainId: DomainId, monthKey: string) {
    const key = getMonthBranchKey(domainId, monthKey);
    setExpandedMonths((prev) => ({
      ...prev,
      [key]: !(prev[key] ?? true),
    }));
  }

  function toggleEventNode(nodeId: string) {
    setExpandedEvents((prev) => ({
      ...prev,
      [nodeId]: !prev[nodeId],
    }));
  }

  function toggleDomainNode(domainId: DomainId) {
    setCollapsedDomains((prev) => ({
      ...prev,
      [domainId]: !prev[domainId],
    }));
  }

  function expandAllHierarchy() {
    setCollapsedDomains({});
    const nextMonths: Record<string, boolean> = {};
    visibleDomains.forEach((d) => {
      visibleMonths.forEach((m) => {
        nextMonths[getMonthBranchKey(d.domainId, m.monthKey)] = true;
      });
    });
    setExpandedMonths(nextMonths);
  }

  function collapseAllMonths() {
    setCollapsedDomains({});
    const nextMonths: Record<string, boolean> = {};
    visibleDomains.forEach((d) => {
      visibleMonths.forEach((m) => {
        nextMonths[getMonthBranchKey(d.domainId, m.monthKey)] = false;
      });
    });
    setExpandedMonths(nextMonths);
    setExpandedEvents({});
  }

  function expandAllEvents() {
    expandAllHierarchy();
    const nextEvents: Record<string, boolean> = {};
    visibleNodes.forEach((n) => {
      nextEvents[n.id] = true;
    });
    setExpandedEvents(nextEvents);
  }

  function collapseAllEvents() {
    setExpandedEvents({});
  }

  function toggleMonthFilter(monthKey: string) {
    setSelectedMonths((prev) =>
      prev.includes(monthKey) ? prev.filter((m) => m !== monthKey) : [...prev, monthKey].sort()
    );
  }

  function selectContiguousMonths(startIdx: number, count: number) {
    const slice = model.months.slice(startIdx, startIdx + count).map((m) => m.monthKey);
    setSelectedMonths(slice);
  }

  // Group visible nodes by (domainId -> monthKey) for fast hierarchical lookup
  const nodesByDomainMonth = useMemo(() => {
    const map = new Map<string, EventTreeNode[]>();
    for (const node of visibleNodes) {
      const k = `${node.domainId}::${node.monthKey}`;
      const arr = map.get(k) || [];
      arr.push(node);
      map.set(k, arr);
    }
    return map;
  }, [visibleNodes]);

  return (
    <div className="min-h-[calc(100vh-69px)] bg-[#F3EFE6] flex flex-col">
      {/* Top Investigation & Filter Toolbar */}
      <div className="sticky top-0 z-20 border-b border-[#D6CEBE] bg-[#FBF9F5] shadow-2xs">
        <div className="mx-auto max-w-[1280px] px-6 py-3.5 space-y-3">
          {/* Row 1: Domain Dropdown + Timeline Dropdown + Tree Expand/Collapse Actions */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              {/* Domain Selector Dropdown */}
              <div className="flex items-center gap-2">
                <label
                  htmlFor="event-tree-domain"
                  className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#57534E] whitespace-nowrap"
                >
                  Domain
                </label>
                <select
                  id="event-tree-domain"
                  value={selectedDomain}
                  onChange={(e) => {
                    setSelectedDomain(e.target.value as DomainId | 'all');
                    setCollapsedDomains({});
                  }}
                  className="rounded-md border border-[#9A3412]/40 bg-[#FBF9F5] px-3 py-1.5 text-xs font-semibold text-[#1C1917] shadow-2xs focus:outline-none focus:border-[#9A3412]"
                >
                  {LIFELINE_DOMAINS.map((d) => {
                    const dom = model.domains.find((x) => x.domainId === d.id);
                    const count = dom?.nodes.length ?? 0;
                    return (
                      <option key={d.id} value={d.id}>
                        {d.name} ({count} events)
                      </option>
                    );
                  })}
                  <option value="all">
                    All 7 Domains ({model.allNodes.length} events)
                  </option>
                </select>
              </div>

              {/* Timeline / AD Window Dropdown */}
              {model.adWindows.length > 0 && (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="event-tree-timeline"
                    className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#57534E] whitespace-nowrap"
                  >
                    Timeline
                  </label>
                  <select
                    id="event-tree-timeline"
                    value={selectedAdKey}
                    onChange={(e) => {
                      setSelectedAdKey(e.target.value);
                      setSelectedMonths([]);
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

              {/* Polarity Filter */}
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
                    onClick={() => setSentimentFilter(id)}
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
            </div>

            {/* Expand / Collapse Controls */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={expandAllHierarchy}
                className="inline-flex items-center gap-1 rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1.5 text-[11px] font-medium text-[#1C1917] hover:bg-[#EBE5D8] whitespace-nowrap"
              >
                <ChevronsUpDown className="w-3.5 h-3.5 text-[#9A3412]" />
                Expand Months
              </button>
              <button
                type="button"
                onClick={collapseAllMonths}
                className="inline-flex items-center gap-1 rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1.5 text-[11px] font-medium text-[#1C1917] hover:bg-[#EBE5D8] whitespace-nowrap"
              >
                <ChevronsDownUp className="w-3.5 h-3.5 text-[#57534E]" />
                Collapse Months
              </button>
              <button
                type="button"
                onClick={
                  Object.values(expandedEvents).some(Boolean)
                    ? collapseAllEvents
                    : expandAllEvents
                }
                className="inline-flex items-center gap-1 rounded border border-[#1C1917] bg-[#1C1917] px-2.5 py-1.5 text-[11px] font-medium text-[#FBF9F5] hover:bg-[#1C1917]/85 whitespace-nowrap"
              >
                {Object.values(expandedEvents).some(Boolean)
                  ? 'Collapse Event Details'
                  : 'Expand Event Details'}
              </button>
            </div>
          </div>

          {/* Row 2: Month & PD Filter Strip */}
          <div className="flex items-center gap-2 border-t border-[#E5DFD3] pt-2.5 overflow-x-auto">
            <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-[#57534E] whitespace-nowrap shrink-0">
              <CalendarRange className="w-3.5 h-3.5" />
              Months &amp; PDs:
            </span>
            <button
              type="button"
              onClick={() => setSelectedMonths([])}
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
                    onClick={() => toggleMonthFilter(m.monthKey)}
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

      {/* Main Hierarchical Expandable/Collapsible Event Tree Canvas */}
      <div className="mx-auto max-w-[1280px] w-full px-6 py-6 space-y-5">
        {/* Status & Legend Strip */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[#D6CEBE] bg-[#FBF9F5] px-5 py-3 shadow-[0_2px_6px_rgba(28,25,23,0.04)]">
          <div className="flex flex-wrap items-center gap-3 text-xs text-[#57534E]">
            <span className="font-mono font-semibold text-[#1C1917]">
              {bundle.profile.personId}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {visibleDomains.length === 1
                ? visibleDomains[0].domainName
                : `${visibleDomains.length} Domains`}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{visibleMonths.length} months shown</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{visibleStats.total} event nodes</span>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs font-mono">
            <span className="inline-flex items-center gap-1.5 text-[#15803D] font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-[#16A34A] shadow-2xs" />
              Positive ({visibleStats.pos})
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#B45309] font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-[#D97706] shadow-2xs" />
              In-Between ({visibleStats.neu})
            </span>
            <span className="inline-flex items-center gap-1.5 text-[#B91C1C] font-semibold">
              <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626] shadow-2xs" />
              Caution / Friction ({visibleStats.cau})
            </span>
          </div>
        </div>

        {loading && (
          <div className="rounded-lg border border-[#D6CEBE] bg-[#FBF9F5] px-5 py-4 text-xs font-mono text-[#57534E]">
            Loading Event Ledgers for {bundle.profile.personId}...
          </div>
        )}

        {loadError && (
          <div className="rounded-lg border border-[#B91C1C]/30 bg-[#FEF2F2] px-5 py-4 text-xs text-[#B91C1C]">
            {loadError}
          </div>
        )}

        {!loading && !model.hasRealLedgers && (
          <div className="rounded-lg border border-[#9A3412]/30 bg-[#FBF9F5] px-5 py-4 flex flex-wrap items-center justify-between gap-4 shadow-2xs">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#1C1917]">
                No PD Event Ledgers generated yet for {bundle.profile.personId}
              </p>
              <p className="text-xs text-[#57534E]">
                Showing the Month &amp; PD branch skeleton below. Generate Event Ledgers in
                Pipeline &amp; Ledgers to populate expandable Green, Yellow, and Red sibling events
                under every month.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenPipeline}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#9A3412] px-4 py-2 text-xs font-medium text-[#FBF9F5] hover:bg-[#7C2D12] transition-colors whitespace-nowrap"
            >
              Open Pipeline &amp; Ledgers
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Tree Hierarchy: Domain Root -> Month Nodes (Expandable) -> Sibling Event Nodes (Expandable) */}
        <div className="space-y-6">
          {visibleDomains.map((dom: DomainTreeBranch) => {
            const domainCollapsed = Boolean(collapsedDomains[dom.domainId]);
            const accent = DOMAIN_ACCENT_STYLES[dom.domainId];

            const domainVisibleNodes = visibleNodes.filter((n) => n.domainId === dom.domainId);
            const domPos = domainVisibleNodes.filter((n) => n.sentiment === 'positive').length;
            const domNeu = domainVisibleNodes.filter((n) => n.sentiment === 'neutral').length;
            const domCau = domainVisibleNodes.filter((n) => n.sentiment === 'caution').length;

            return (
              <section key={dom.domainId} className="space-y-0">
                {/* LEVEL 0: Domain Root Node (Tactile 3D-Elevated Card) */}
                <div
                  className={`rounded-lg border border-[#CFC6B4] border-b-[3px] border-l-4 ${accent.border} bg-[#FBF9F5] shadow-[0_4px_14px_rgba(28,25,23,0.07)] transition-all`}
                >
                  <button
                    type="button"
                    onClick={() => toggleDomainNode(dom.domainId)}
                    className="w-full px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-[#F7F3EA] rounded-lg transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center justify-center w-7 h-7 rounded-md border border-[#D6CEBE] bg-[#F3EFE6] text-[#1C1917] shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]">
                        {domainCollapsed ? (
                          <ChevronRight className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </span>
                      <GitBranch className="w-4 h-4 text-[#9A3412] shrink-0" />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-serif text-lg font-semibold text-[#1C1917]">
                            {dom.domainName}
                          </h2>
                          <span
                            className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold ${accent.badgeBg} ${accent.badgeText}`}
                          >
                            Baseline {dom.baselineScore}%
                          </span>
                        </div>
                        <p className="font-mono text-[11px] text-[#57534E]">
                          {visibleMonths.length} month branches · {domainVisibleNodes.length} sibling
                          events
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4">
                      <SentimentSummaryCounts pos={domPos} neu={domNeu} cau={domCau} />
                    </div>
                  </button>
                </div>

                {/* LEVEL 1: Month + PD Child Branch Nodes */}
                {!domainCollapsed && (
                  <div className="ml-6 sm:ml-9 pl-6 border-l-2 border-[#C8BFB0] pt-4 space-y-4">
                    {visibleMonths.length === 0 ? (
                      <div className="rounded-md border border-dashed border-[#C8BFB0] bg-[#FBF9F5]/80 px-4 py-3 text-xs text-[#57534E]">
                        No month slots match the current filter.
                      </div>
                    ) : (
                      visibleMonths.map((month: TreeMonthSlot) => {
                        const monthNodes =
                          nodesByDomainMonth.get(`${dom.domainId}::${month.monthKey}`) || [];
                        const expanded = isMonthExpanded(dom.domainId, month.monthKey);
                        const mPos = monthNodes.filter((n) => n.sentiment === 'positive').length;
                        const mNeu = monthNodes.filter((n) => n.sentiment === 'neutral').length;
                        const mCau = monthNodes.filter((n) => n.sentiment === 'caution').length;

                        return (
                          <div key={month.monthKey} className="relative">
                            {/* Horizontal Tree Branch Connector to Month Node */}
                            <span
                              aria-hidden="true"
                              className="absolute -left-6 top-6 w-6 border-t-2 border-[#C8BFB0]"
                            />

                            {/* Month + PD Parent Card (Expandable / Collapsible) */}
                            <div className="rounded-lg border border-[#D4CBB8] border-b-[3px] bg-[#FBF9F5] shadow-[0_3px_10px_rgba(28,25,23,0.06)] hover:shadow-[0_5px_14px_rgba(28,25,23,0.09)] transition-shadow">
                              <button
                                type="button"
                                onClick={() => toggleMonthNode(dom.domainId, month.monthKey)}
                                className="w-full px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-left hover:bg-[#F6F2E8] rounded-lg transition-colors"
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <span className="inline-flex items-center justify-center w-6 h-6 rounded border border-[#D6CEBE] bg-[#F3EFE6] text-[#1C1917] shrink-0">
                                    {expanded ? (
                                      <ChevronDown className="w-3.5 h-3.5" />
                                    ) : (
                                      <ChevronRight className="w-3.5 h-3.5" />
                                    )}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-serif text-base font-semibold text-[#9A3412]">
                                        {month.fullLabel}
                                      </span>
                                      <span className="rounded border border-[#D6CEBE] bg-[#F3EFE6] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#1C1917]">
                                        {month.primaryPdLabel}
                                      </span>
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center gap-3 shrink-0">
                                  <SentimentSummaryCounts pos={mPos} neu={mNeu} cau={mCau} />
                                  <span className="font-mono text-[11px] text-[#57534E] rounded bg-[#F3EFE6] px-2 py-0.5 border border-[#E5DFD3]">
                                    {monthNodes.length}{' '}
                                    {monthNodes.length === 1 ? 'event' : 'events'}
                                  </span>
                                </div>
                              </button>
                            </div>

                            {/* LEVEL 2: Sibling Event Nodes Under This Month */}
                            {expanded && (
                              <div className="ml-5 sm:ml-8 pl-6 border-l-2 border-[#D4CBB8] pt-3 pb-1 space-y-2.5">
                                {monthNodes.length === 0 ? (
                                  <div className="relative">
                                    <span
                                      aria-hidden="true"
                                      className="absolute -left-6 top-4 w-6 border-t-2 border-[#D4CBB8]"
                                    />
                                    <div className="rounded-md border border-dashed border-[#D4CBB8] bg-[#FBF9F5]/75 px-3.5 py-2.5 text-xs text-[#57534E]">
                                      {dom.ledgerLoaded
                                        ? 'No event triggers recorded for this month / polarity filter.'
                                        : 'Ledger not generated yet for this domain.'}
                                    </div>
                                  </div>
                                ) : (
                                  monthNodes.map((node: EventTreeNode) => {
                                    const eventExpanded = Boolean(expandedEvents[node.id]);
                                    const cardAccent =
                                      node.sentiment === 'positive'
                                        ? 'border-[#16A34A]/35 hover:border-[#16A34A]/70'
                                        : node.sentiment === 'caution'
                                          ? 'border-[#DC2626]/35 hover:border-[#DC2626]/70'
                                          : 'border-[#D97706]/35 hover:border-[#D97706]/70';

                                    return (
                                      <div key={node.id} className="relative">
                                        {/* Horizontal Tree Branch Connector to Sibling Event Node */}
                                        <span
                                          aria-hidden="true"
                                          className="absolute -left-6 top-5 w-6 border-t-2 border-[#D4CBB8]"
                                        />

                                        {/* Sibling Event Node Card (Tactile 3D Depth + Expandable Leaf) */}
                                        <div
                                          className={`rounded-lg border border-b-[3px] bg-[#FBF9F5] shadow-[0_2px_8px_rgba(28,25,23,0.05)] transition-all ${cardAccent}`}
                                        >
                                          <button
                                            type="button"
                                            onClick={() => toggleEventNode(node.id)}
                                            className="w-full px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-left rounded-lg hover:bg-[#FAF6ED] transition-colors"
                                          >
                                            <div className="flex items-center gap-3 min-w-0 flex-1">
                                              <span className="inline-flex items-center justify-center w-5 h-5 rounded border border-[#E5DFD3] bg-[#F3EFE6] text-[#57534E] shrink-0">
                                                {eventExpanded ? (
                                                  <ChevronDown className="w-3.5 h-3.5" />
                                                ) : (
                                                  <ChevronRight className="w-3.5 h-3.5" />
                                                )}
                                              </span>

                                              {/* Green / Yellow / Red Tactile Status Icon */}
                                              <SentimentOrbIcon sentiment={node.sentiment} />

                                              <div className="min-w-0 flex-1 space-y-0.5">
                                                <div className="flex flex-wrap items-center gap-2">
                                                  <span className="text-sm font-semibold text-[#1C1917]">
                                                    {node.treeNote}
                                                  </span>
                                                  {node.transitionTag && (
                                                    <span className="rounded border border-[#D6CEBE] bg-[#F3EFE6] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#15803D]">
                                                      {node.transitionTag}
                                                    </span>
                                                  )}
                                                </div>
                                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-[#57534E]">
                                                  <span className="text-[#1C1917] font-medium">
                                                    {node.pdLabel}
                                                  </span>
                                                  <span aria-hidden="true">·</span>
                                                  <span>{node.dateWindow}</span>
                                                  <span aria-hidden="true">·</span>
                                                  <span className="text-[#1E3A8A]">
                                                    {node.scenarioId}
                                                  </span>
                                                </div>
                                              </div>
                                            </div>

                                            <div className="flex items-center gap-2 shrink-0">
                                              <span
                                                className={`rounded px-2 py-0.5 font-mono text-[11px] font-semibold ${
                                                  node.sentiment === 'positive'
                                                    ? 'bg-[#F0FDF4] text-[#15803D] border border-[#16A34A]/30'
                                                    : node.sentiment === 'caution'
                                                      ? 'bg-[#FEF2F2] text-[#B91C1C] border border-[#DC2626]/30'
                                                      : 'bg-[#FFFBEB] text-[#B45309] border border-[#D97706]/30'
                                                }`}
                                              >
                                                {node.polarity}
                                              </span>
                                            </div>
                                          </button>

                                          {/* LEVEL 3: Expanded Sibling Event Detail Leaf */}
                                          {eventExpanded && (
                                            <div className="border-t border-[#E5DFD3] bg-[#F7F3EA]/70 px-4 py-3 ml-5 sm:ml-8 mr-3 mb-3 mt-1 rounded-md border border-[#E5DFD3] space-y-2.5">
                                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                                                <div>
                                                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#57534E] block">
                                                    Primary Trigger
                                                  </span>
                                                  <span className="font-mono text-[#1C1917]">
                                                    {node.primaryTrigger}
                                                  </span>
                                                </div>
                                                <div>
                                                  <span className="font-mono text-[10px] uppercase tracking-wider text-[#57534E] block">
                                                    Lunar Context &amp; Corridor
                                                  </span>
                                                  <span className="font-mono text-[#1C1917]">
                                                    {node.lunarContext} · {node.corridorId}
                                                  </span>
                                                </div>
                                              </div>

                                              <div className="space-y-1">
                                                <span className="font-mono text-[10px] uppercase tracking-wider text-[#57534E] block">
                                                  Ledger Event Note
                                                </span>
                                                <p className="text-xs leading-relaxed text-[#1C1917]">
                                                  {node.eventDescription}
                                                </p>
                                              </div>

                                              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#E5DFD3]">
                                                <span className="font-mono text-[11px] text-[#57534E]">
                                                  {node.mdLord} MD &gt; {node.adLord} AD &gt;{' '}
                                                  {node.pdLabel}
                                                </span>
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    onOpenQa(
                                                      node.mdLord,
                                                      node.adLord,
                                                      node.domainId
                                                    )
                                                  }
                                                  className="inline-flex items-center gap-1.5 rounded bg-[#1C1917] px-3 py-1.5 text-xs font-medium text-[#FBF9F5] hover:bg-[#1C1917]/85 whitespace-nowrap"
                                                >
                                                  <Sparkles className="w-3.5 h-3.5" />
                                                  Ask in Q&amp;A
                                                </button>
                                              </div>
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
};
