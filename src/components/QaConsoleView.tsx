import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Send,
  Sparkles,
} from 'lucide-react';
import {
  LIFELINE_DOMAINS,
  type AppSettings,
  type DomainId,
  type ModelProfileId,
} from '../shared/lifeline';
import type { LoadedProfileBundle } from './NatalAtlasView';

interface QaConsoleViewProps {
  bundle: LoadedProfileBundle;
  settings: AppSettings;
  activeProfile: ModelProfileId;
  initialWindow: { mdLord: string; adLord: string; domainId?: DomainId };
  onOpenSettings?: () => void;
}

interface RoutingSummary {
  autoRoutedDasha: boolean;
  autoRoutedDomain: boolean;
  domainMode?: 'auto' | 'single' | 'hybrid';
  targetMonthLabel: string;
  yearMonthKeys: string[];
  isForwardLooking: boolean;
  monthMatchedCount: number;
  monthCoverageNote: string | null;
  resolvedAdWindows: string[];
  targetMode: 'local' | 'public';
}

interface TimelineMilestone {
  dateWindow: string;
  pdLabel: string;
  phaseNote: string;
}

interface PossibilityEntry {
  optionRank?: number;
  optionLabel?: string;
  possibility: string;
  scenarioId: string;
  likelihood: string;
  howItWillHappen: string;
  keyWindows: string;
  timelineMilestones?: TimelineMilestone[];
}

interface QaResponsePayload {
  answer: {
    verdictSummary: string;
    supportedInAd: boolean;
    matchedDomainIds: string[];
    matchedScenarioIds: string[];
    possibilitiesAndHow?: PossibilityEntry[];
    recommendedWindows: Array<{
      eventNumber?: number;
      pdLabel: string;
      dateWindow: string;
      corridorId: string;
      trigger: string;
      polarity?: string;
      meaning: string;
    }>;
    caveatsAndScenarios: string;
  };
  modelUsed: string;
  providerUsed: string;
  elapsedMs?: number;
  sourceProfile: ModelProfileId;
  matchedDomains: string[];
  ledgerFilesRead: string[];
  ledgerBytesRead: number;
  triggersScannedCount: number;
  totalLedgerTriggers: number;
  routingSummary?: RoutingSummary;
}

function formatClockSeconds(totalSecs: number): string {
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatDurationMs(ms?: number): string {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return '';
  const totalSec = ms / 1000;
  if (totalSec < 60) return `${totalSec.toFixed(1)}s`;
  const mins = Math.floor(totalSec / 60);
  const remSec = Math.round(totalSec % 60);
  return `${mins}m ${String(remSec).padStart(2, '0')}s`;
}

const ORDINAL_OPTION_LABELS = [
  'First Option',
  'Second Option',
  'Third Option',
  'Fourth Option',
  'Fifth Option',
  'Sixth Option',
];

function getLikelihoodRank(raw: string): number {
  const v = String(raw || '').trim().toLowerCase();
  if (/\b(very\s+high|high|strong|primary)\b/.test(v)) return 0;
  if (/\b(moderate|medium|secondary|mixed)\b/.test(v)) return 1;
  return 2;
}

function sortOptionsByLikelihood(options: PossibilityEntry[]): PossibilityEntry[] {
  return options
    .map((item, idx) => ({ item, idx }))
    .sort(
      (a, b) =>
        getLikelihoodRank(a.item.likelihood) - getLikelihoodRank(b.item.likelihood) || a.idx - b.idx
    )
    .map(({ item }) => item);
}

function getOrdinalOptionLabel(index: number): string {
  return ORDINAL_OPTION_LABELS[index] || `Option ${index + 1}`;
}

function stripPdParenthetical(text: string): string {
  return String(text || '')
    .replace(/\(\s*PD\s*#\d+[^)]*\)/gi, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function deriveOptionTimelineMilestones(
  item: PossibilityEntry,
  recommendedWindows: QaResponsePayload['answer']['recommendedWindows']
): TimelineMilestone[] {
  if (Array.isArray(item.timelineMilestones) && item.timelineMilestones.length > 0) {
    return item.timelineMilestones.map((m) => ({
      dateWindow: String(m.dateWindow || '').trim(),
      pdLabel: '',
      phaseNote: String(m.phaseNote || '').trim(),
    }));
  }

  const rawText = stripPdParenthetical(item.keyWindows || '');
  if (!rawText) {
    const matched = recommendedWindows.slice(0, 2);
    return matched.map((w) => ({
      dateWindow: w.dateWindow,
      pdLabel: '',
      phaseNote: w.meaning ? w.meaning.split(/[.!?]/)[0].trim() : '',
    }));
  }

  const segments = rawText
    .split(/\s*[·;|]\s*|\s*,\s*(?=\d{4}-\d{2}-\d{2})/i)
    .map((s) => s.trim())
    .filter(Boolean);

  return segments.map((seg) => {
    const dateMatch = seg.match(/\d{4}-\d{2}-\d{2}(?:\s*\.\.\s*\d{4}-\d{2}-\d{2})?/);
    const dateWindow = dateMatch ? dateMatch[0].replace(/\s+/g, '') : '';
    let remainder = dateMatch ? seg.replace(dateMatch[0], '') : seg;
    remainder = remainder.replace(/^[():\s-]+|[():\s-]+$/g, '').trim();
    return {
      dateWindow: dateWindow || seg,
      pdLabel: '',
      phaseNote: dateWindow ? remainder : '',
    };
  });
}

interface QaPromptBundle {
  systemInstruction: string;
  userPrompt: string;
  outputSchemaJson: string;
  triggersIncluded: number;
}

interface QaPromptPreviewPayload {
  previewOnly: true;
  sourceProfile: ModelProfileId;
  matchedDomains: string[];
  ledgerFilesRead: string[];
  ledgerBytesRead: number;
  triggersScannedCount: number;
  totalLedgerTriggers: number;
  routingSummary: RoutingSummary;
  prompts: {
    local: QaPromptBundle;
    public: QaPromptBundle;
  };
}

const PRESET_QUESTIONS = [
  'I resigned from my job in June 2026. When will I get a new job back?',
  'How is August 2026 looking for career growth, role changes, or work pressure?',
  'Will marriage, romance, or a committed relationship happen in 2027?',
  'What property, relocation, or legal risk windows show up in 2026 or 2027?',
  'How do my career and finances interact during late 2026 and 2027?',
];

const HYBRID_PRESETS: Array<{ label: string; domains: DomainId[] }> = [
  { label: 'Career + Finance', domains: ['career', 'finance'] },
  { label: 'Finance + Health', domains: ['finance', 'health'] },
  { label: 'Career + Finance + Health', domains: ['career', 'finance', 'health'] },
  { label: 'Relationships + Career + Finance', domains: ['relationships', 'career', 'finance'] },
  { label: 'All 7 Domains', domains: LIFELINE_DOMAINS.map((d) => d.id) },
];

function sameDomainSet(a: DomainId[], b: DomainId[]): boolean {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  return b.every((item) => setA.has(item));
}

export const QaConsoleView: React.FC<QaConsoleViewProps> = ({
  bundle,
  settings,
  activeProfile,
  initialWindow,
  onOpenSettings,
}) => {
  const [domainMode, setDomainMode] = useState<'auto' | 'single' | 'hybrid'>(
    initialWindow.domainId ? 'single' : 'auto'
  );
  const [singleDomain, setSingleDomain] = useState<DomainId>(
    initialWindow.domainId || 'career'
  );
  const [hybridDomains, setHybridDomains] = useState<DomainId[]>(
    initialWindow.domainId && initialWindow.domainId !== 'career'
      ? [initialWindow.domainId, 'finance']
      : ['career', 'finance']
  );
  const [providerOverride, setProviderOverride] = useState<'private' | 'gemini' | 'anthropic'>(
    settings.qaProvider === 'gemini'
      ? 'gemini'
      : settings.qaProvider === 'anthropic'
        ? 'anthropic'
        : 'private'
  );
  const [question, setQuestion] = useState(PRESET_QUESTIONS[0]);

  // Optional advanced MD/AD pin — hidden under <details> and off by default
  const [pinDashaManually, setPinDashaManually] = useState(false);
  const [mdLord, setMdLord] = useState(initialWindow.mdLord);
  const [adLord, setAdLord] = useState(initialWindow.adLord);

  const [loading, setLoading] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [promptSyncing, setPromptSyncing] = useState(false);
  const [promptNotice, setPromptNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<QaResponsePayload | null>(null);
  const [promptPreview, setPromptPreview] = useState<QaPromptPreviewPayload | null>(null);
  const [previewTab, setPreviewTab] = useState<'local' | 'public'>(
    settings.qaProvider === 'gemini' || settings.qaProvider === 'anthropic' ? 'public' : 'local'
  );
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [querySectionOpen, setQuerySectionOpen] = useState(true);
  const [promptSectionOpen, setPromptSectionOpen] = useState(true);
  const [resultSectionOpen, setResultSectionOpen] = useState(true);

  useEffect(() => {
    setPreviewTab(providerOverride === 'private' ? 'local' : 'public');
  }, [providerOverride]);

  useEffect(() => {
    if (!loading) {
      return;
    }
    setElapsedSeconds(0);
    const started = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - started) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [loading]);

  const hybridKey = hybridDomains.join(',');

  function toggleHybridDomain(domainId: DomainId) {
    setHybridDomains((prev) => {
      if (prev.includes(domainId)) {
        return prev.length > 1 ? prev.filter((d) => d !== domainId) : prev;
      }
      return [...prev, domainId];
    });
  }

  function formatDomainSelectionLabel(): string {
    if (domainMode === 'auto') return 'Auto-Route Domain';
    if (domainMode === 'single') return `${singleDomain}.json`;
    return `Hybrid: ${hybridDomains.map((d) => `${d}.json`).join(' + ')}`;
  }

  useEffect(() => {
    const trimmed = question.trim();
    if (!trimmed) {
      setPromptPreview(null);
      setPromptNotice(null);
      setPromptSyncing(false);
      return;
    }

    const activeDomainFilters =
      domainMode === 'single'
        ? [singleDomain]
        : domainMode === 'hybrid'
          ? hybridDomains
          : undefined;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setPromptSyncing(true);
      try {
        const res = await fetch(
          `/api/profiles/${encodeURIComponent(bundle.profile.personId)}/qa`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              modelProfile: activeProfile,
              mdLord: pinDashaManually ? mdLord : 'auto',
              adLord: pinDashaManually ? adLord : 'auto',
              providerOverride,
              domainFilter: domainMode === 'auto' ? 'auto' : undefined,
              domainFilters: activeDomainFilters,
              question,
              previewOnly: true,
            }),
          }
        );
        const data = await res.json();
        if (controller.signal.aborted) return;
        if (!res.ok) {
          setPromptPreview(null);
          setPromptNotice(
            data.error || 'Generate the matching Domain Ledger in Pipeline to construct this prompt.'
          );
          return;
        }
        setPromptPreview(data as QaPromptPreviewPayload);
        setPromptNotice(null);
      } catch (err) {
        if (controller.signal.aborted) return;
        setPromptNotice(
          err instanceof Error ? err.message : 'Unable to construct prompt for this query yet.'
        );
      } finally {
        if (!controller.signal.aborted) {
          setPromptSyncing(false);
        }
      }
    }, 280);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [
    bundle.profile.personId,
    activeProfile,
    pinDashaManually,
    mdLord,
    adLord,
    providerOverride,
    domainMode,
    singleDomain,
    hybridKey,
    question,
  ]);

  const selectedMdObj =
    bundle.dashaMasterTree.mahadashas.find((m) => m.mdLord === mdLord) ||
    bundle.dashaMasterTree.mahadashas[0];

  function buildRequestPayload(previewOnly = false) {
    const activeDomainFilters =
      domainMode === 'single'
        ? [singleDomain]
        : domainMode === 'hybrid'
          ? hybridDomains
          : undefined;
    return {
      modelProfile: activeProfile,
      mdLord: pinDashaManually ? mdLord : 'auto',
      adLord: pinDashaManually ? adLord : 'auto',
      providerOverride,
      domainFilter: domainMode === 'auto' ? 'auto' : undefined,
      domainFilters: activeDomainFilters,
      question,
      previewOnly,
    };
  }

  async function handleAsk(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/profiles/${encodeURIComponent(bundle.profile.personId)}/qa`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(buildRequestPayload(false)),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Q&A request failed.');
      setResult(data as QaResponsePayload);
      setResultSectionOpen(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unexpected Q&A error.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCopyCombinedPrompt(bundleToCopy: QaPromptBundle) {
    const text = [
      '=== SYSTEM INSTRUCTION ===',
      bundleToCopy.systemInstruction,
      '',
      '=== USER PROMPT & ROUTED LEDGER JSON ===',
      bundleToCopy.userPrompt,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  }

  const activePreviewBundle = promptPreview
    ? previewTab === 'local'
      ? promptPreview.prompts.local
      : promptPreview.prompts.public
    : null;

  return (
    <div className="mx-auto max-w-[1180px] px-6 py-8 space-y-8">
      <div className="border-b border-[#E5DFD3] pb-6 space-y-2">
        <p className="text-xs font-medium tracking-widest uppercase text-[#9A3412]">
          {bundle.profile.personId} · Unified Artifact Store: Gemini · Reasoning: Private LLM ·
          Gemini · Anthropic Claude
        </p>
        <h1 className="font-serif text-3xl font-semibold text-[#1C1917]">
          Downstream Q&amp;A (Month-First Auto-Routing)
        </h1>
        <p className="text-sm text-[#57534E] max-w-3xl leading-relaxed">
          Ask in plain language with just a month or year (no MD, AD, or PD selection needed). The
          router inspects your question, maps the target domain(s), resolves overlapping saved{' '}
          <strong className="text-[#1C1917]">Gemini</strong> JSON ledger files automatically, and
          runs final prediction using <strong className="text-[#1C1917]">Private LLM</strong>,{' '}
          <strong className="text-[#1C1917]">Gemini</strong>, or{' '}
          <strong className="text-[#1C1917]">Anthropic Claude</strong>.
        </p>
      </div>

      <section className="border border-[#E5DFD3] bg-[#F3EFE6]/55 rounded-lg p-6 space-y-5">
        <div
          className={`flex flex-wrap items-center justify-between gap-4 ${
            querySectionOpen ? 'border-b border-[#E5DFD3] pb-4' : ''
          }`}
        >
          <div className="space-y-0.5 min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9A3412]">
              01. Ask Downstream Q&amp;A Console
            </p>
            {!querySectionOpen && (
              <p className="text-xs text-[#57534E] truncate max-w-2xl">
                {providerOverride === 'private'
                  ? 'Private LLM'
                  : providerOverride === 'anthropic'
                    ? 'Anthropic Claude'
                    : 'Gemini'}{' '}
                · {formatDomainSelectionLabel()} · {question}
              </p>
            )}
          </div>

          <button
            type="button"
            aria-expanded={querySectionOpen}
            onClick={() => setQuerySectionOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-1.5 text-xs font-medium text-[#1C1917] hover:bg-[#EBE5D8] transition-colors whitespace-nowrap shrink-0"
          >
            {querySectionOpen ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                Minimize
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                Expand
              </>
            )}
          </button>
        </div>

        {querySectionOpen && (
          <form onSubmit={handleAsk} className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-7 space-y-2.5">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                  Target Domain Ledger(s) &amp; Hybrid Mode
                </label>

                <div className="grid grid-cols-3 gap-1 p-1 bg-[#EBE5D8] rounded">
                  <button
                    type="button"
                    onClick={() => setDomainMode('auto')}
                    className={`px-2 py-1.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                      domainMode === 'auto'
                        ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs'
                        : 'text-[#57534E] hover:text-[#1C1917]'
                    }`}
                  >
                    Auto-Route
                  </button>
                  <button
                    type="button"
                    onClick={() => setDomainMode('single')}
                    className={`px-2 py-1.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                      domainMode === 'single'
                        ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs'
                        : 'text-[#57534E] hover:text-[#1C1917]'
                    }`}
                  >
                    Single Domain
                  </button>
                  <button
                    type="button"
                    onClick={() => setDomainMode('hybrid')}
                    className={`px-2 py-1.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                      domainMode === 'hybrid'
                        ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs'
                        : 'text-[#57534E] hover:text-[#1C1917]'
                    }`}
                  >
                    Hybrid (Combine)
                  </button>
                </div>

                {domainMode === 'auto' && (
                  <p className="text-[11px] text-[#57534E] leading-relaxed">
                    Automatically detects matching domain JSON(s) and month/year timeframe directly
                    from your question text.
                  </p>
                )}

                {domainMode === 'single' && (
                  <div className="space-y-1.5">
                    <select
                      value={singleDomain}
                      onChange={(e) => setSingleDomain(e.target.value as DomainId)}
                      className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-xs font-medium text-[#1C1917]"
                    >
                      {LIFELINE_DOMAINS.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.id}.json ({d.shortLabel})
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] text-[#57534E]">
                      Focuses reasoning strictly on <span className="font-mono">{singleDomain}.json</span>{' '}
                      while still auto-detecting timeframe from your question.
                    </p>
                  </div>
                )}

                {domainMode === 'hybrid' && (
                  <div className="rounded border border-[#E5DFD3] bg-[#FBF9F5] p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#57534E] mr-1">
                        Quick Combos:
                      </span>
                      {HYBRID_PRESETS.map((preset) => {
                        const isActive = sameDomainSet(hybridDomains, preset.domains);
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => setHybridDomains(preset.domains)}
                            className={`rounded border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                              isActive
                                ? 'border-[#9A3412] bg-[#9A3412] text-[#FBF9F5]'
                                : 'border-[#D6CEBE] bg-[#F3EFE6]/70 text-[#1C1917] hover:bg-[#EBE5D8]'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[#E5DFD3]">
                      {LIFELINE_DOMAINS.map((d) => {
                        const checked = hybridDomains.includes(d.id);
                        return (
                          <button
                            key={d.id}
                            type="button"
                            aria-pressed={checked}
                            onClick={() => toggleHybridDomain(d.id)}
                            className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                              checked
                                ? 'border-[#9A3412]/70 bg-[#9A3412]/10 text-[#9A3412]'
                                : 'border-[#D6CEBE] bg-[#FBF9F5] text-[#57534E] hover:text-[#1C1917]'
                            }`}
                          >
                            <span
                              className={`inline-flex h-3 w-3 items-center justify-center rounded-[2px] border text-[9px] ${
                                checked
                                  ? 'border-[#9A3412] bg-[#9A3412] text-[#FBF9F5]'
                                  : 'border-[#D6CEBE] bg-white'
                              }`}
                            >
                              {checked ? '✓' : ''}
                            </span>
                            {d.shortLabel}
                          </button>
                        );
                      })}
                    </div>

                    <p className="text-[11px] text-[#57534E] font-mono">
                      Combining ({hybridDomains.length}):{' '}
                      <span className="text-[#1C1917]">
                        {hybridDomains.map((d) => `${d}.json`).join(' + ')}
                      </span>
                    </p>
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 space-y-2.5">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                  Downstream Q&amp;A Engine
                </label>
            <div className="grid grid-cols-3 gap-1 p-1 bg-[#EBE5D8] rounded">
              <button
                type="button"
                onClick={() => setProviderOverride('private')}
                className={`px-1.5 py-1.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                  providerOverride === 'private'
                    ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                Private LLM
              </button>
              <button
                type="button"
                onClick={() => setProviderOverride('gemini')}
                className={`px-1.5 py-1.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                  providerOverride === 'gemini'
                    ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                Gemini
              </button>
              <button
                type="button"
                onClick={() => setProviderOverride('anthropic')}
                className={`px-1.5 py-1.5 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                  providerOverride === 'anthropic'
                    ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                Anthropic Claude
              </button>
            </div>
            <p className="text-[11px] text-[#57534E]">
              Reads the full routed Gemini ledger file(s). Private LLM runs with no timeout limit.
            </p>
          </div>
        </div>

        <details className="rounded border border-[#E5DFD3] bg-[#FBF9F5]/75 px-3.5 py-2.5 text-xs">
          <summary className="cursor-pointer font-medium text-[#57534E] select-none">
            Optional Override: Pin Specific MD / AD Window (Currently:{' '}
            <span className="font-mono text-[#1C1917]">
              {pinDashaManually ? `${mdLord} > ${adLord}` : 'Auto-Route From Month & Saved Ledgers'}
            </span>
            )
          </summary>
          <div className="mt-3 pt-3 border-t border-[#E5DFD3] grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <label className="flex items-center gap-2 text-xs text-[#1C1917] sm:col-span-3">
              <input
                type="checkbox"
                checked={pinDashaManually}
                onChange={(e) => setPinDashaManually(e.target.checked)}
                className="rounded border-[#D6CEBE] accent-[#9A3412]"
              />
              <span>Override automatic month-based Dasha routing and pin one MD / AD manually</span>
            </label>

            {pinDashaManually && (
              <>
                <div className="space-y-1">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#57534E]">
                    Mahadasha (MD)
                  </span>
                  <select
                    value={mdLord}
                    onChange={(e) => {
                      const nextMd = bundle.dashaMasterTree.mahadashas.find(
                        (m) => m.mdLord === e.target.value
                      );
                      setMdLord(e.target.value);
                      if (nextMd?.ads[0]) setAdLord(nextMd.ads[0].adLord);
                    }}
                    className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1.5 text-xs"
                  >
                    {bundle.dashaMasterTree.mahadashas.map((m) => (
                      <option key={m.index} value={m.mdLord}>
                        MD #{m.index}: {m.mdLord}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1 sm:col-span-2">
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#57534E]">
                    Antardasha (AD)
                  </span>
                  <select
                    value={adLord}
                    onChange={(e) => setAdLord(e.target.value)}
                    className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-2.5 py-1.5 text-xs"
                  >
                    {(selectedMdObj?.ads || []).map((a) => (
                      <option key={a.code} value={a.adLord}>
                        {a.adLord} ({a.startDate}..{a.endDate})
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}
          </div>
        </details>

        {providerOverride === 'private' &&
          (!settings.privateLlmBaseUrl || !settings.privateLlmModel) && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3.5 py-2.5 text-xs text-[#57534E]">
              <span>
                <strong className="text-[#1C1917]">Private LLM / Ollama (Default):</strong> No
                Ollama model is selected yet. Open Settings to load running Ollama models and save
                your selection, switch to <strong className="text-[#1C1917]">Gemini</strong>, or
                inspect &amp; copy the full constructed prompt below.
              </span>
              <div className="flex items-center gap-3 shrink-0">
                {onOpenSettings && (
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="font-medium text-[#9A3412] hover:underline whitespace-nowrap"
                  >
                    Open Settings
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setProviderOverride('gemini')}
                  className="rounded border border-[#D6CEBE] bg-[#F3EFE6] px-2.5 py-1 text-xs font-medium text-[#1C1917] hover:bg-[#EBE5D8] whitespace-nowrap"
                >
                  Point to Gemini
                </button>
              </div>
            </div>
          )}

        {providerOverride === 'private' &&
          settings.privateLlmBaseUrl &&
          settings.privateLlmModel && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-[#E5DFD3] bg-[#FBF9F5] px-3.5 py-2 text-xs text-[#57534E]">
              <span>
                Active Private LLM:{' '}
                <strong className="font-mono text-[#1C1917]">{settings.privateLlmModel}</strong> ·{' '}
                <span className="font-mono">{settings.privateLlmBaseUrl}</span>
              </span>
              {onOpenSettings && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="text-[#9A3412] font-medium hover:underline whitespace-nowrap"
                >
                  Change Model
                </button>
              )}
            </div>
          )}

        {providerOverride === 'anthropic' && !settings.anthropicHasApiKey && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3.5 py-2.5 text-xs text-[#57534E]">
            <span>
              <strong className="text-[#1C1917]">Anthropic Claude (Q&amp;A Reasoning):</strong> No
              Anthropic API key is saved in Settings yet (unless{' '}
              <span className="font-mono">ANTHROPIC_API_KEY</span> is set on the server). Open
              Settings to configure it, switch to{' '}
              <strong className="text-[#1C1917]">Gemini</strong> or{' '}
              <strong className="text-[#1C1917]">Private LLM</strong>, or inspect &amp; copy the
              full constructed prompt below.
            </span>
            <div className="flex items-center gap-3 shrink-0">
              {onOpenSettings && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="font-medium text-[#9A3412] hover:underline whitespace-nowrap"
                >
                  Open Settings
                </button>
              )}
              <button
                type="button"
                onClick={() => setProviderOverride('gemini')}
                className="rounded border border-[#D6CEBE] bg-[#F3EFE6] px-2.5 py-1 text-xs font-medium text-[#1C1917] hover:bg-[#EBE5D8] whitespace-nowrap"
              >
                Point to Gemini
              </button>
            </div>
          </div>
        )}

        {providerOverride === 'anthropic' && settings.anthropicHasApiKey && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-[#E5DFD3] bg-[#FBF9F5] px-3.5 py-2 text-xs text-[#57534E]">
            <span>
              Active Anthropic Claude:{' '}
              <strong className="font-mono text-[#1C1917]">{settings.anthropicModel}</strong>
            </span>
            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="text-[#9A3412] font-medium hover:underline whitespace-nowrap"
              >
                Change Model
              </button>
            )}
          </div>
        )}

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
              Ask Downstream Q&amp;A (Month / Plain-Language Question)
            </label>
            <div className="flex flex-wrap gap-3">
              {PRESET_QUESTIONS.map((pq, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setQuestion(pq)}
                  className="text-[11px] text-[#9A3412] underline underline-offset-4 hover:text-[#7C2D12] text-left"
                >
                  Sample #{i + 1}
                </button>
              ))}
            </div>
          </div>
          <textarea
            rows={3}
            required
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g., How is August 2026 for my career? or I resigned in June 2026, when will I get a job back?"
            className="w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] p-3 text-sm text-[#1C1917] focus:border-[#9A3412] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-[#57534E]">
            Ledger Store: <strong className="text-[#1C1917]">Gemini (Unified)</strong> · Engine:{' '}
            <strong className="text-[#1C1917]">
              {providerOverride === 'private'
                ? 'Private LLM'
                : providerOverride === 'anthropic'
                  ? 'Anthropic Claude'
                  : 'Gemini'}
            </strong>{' '}
            · Ledgers:{' '}
            <span className="font-mono text-[#1C1917]">{formatDomainSelectionLabel()}</span> ·{' '}
            Dasha:{' '}
            <span className="font-mono text-[#1C1917]">
              {pinDashaManually ? `Pinned ${mdLord} > ${adLord}` : 'Auto-Route'}
            </span>
          </span>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-md bg-[#9A3412] px-5 py-2.5 text-sm font-medium text-[#FBF9F5] hover:bg-[#7C2D12] disabled:opacity-60 transition-colors"
            >
              <Send className="w-4 h-4" />
              {loading
                ? `Running ${
                    providerOverride === 'private'
                      ? 'Private LLM'
                      : providerOverride === 'anthropic'
                        ? 'Anthropic Claude'
                        : 'Gemini'
                  } (${formatClockSeconds(elapsedSeconds)})...`
                : 'Resolve Timeline'}
            </button>
          </div>
        </div>

            {loading && providerOverride === 'private' && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#9A3412]/30 bg-[#FBF9F5] px-4 py-3 text-xs">
                <div className="flex items-center gap-2 text-[#1C1917]">
                  <Clock className="w-4 h-4 text-[#9A3412]" />
                  <span>
                    Running full-file analysis on Private LLM (
                    <span className="font-mono font-semibold">
                      {settings.privateLlmModel || 'Ollama'}
                    </span>
                    ) · <strong className="text-[#9A3412]">No timeout limit</strong>
                  </span>
                </div>
                <span className="font-mono font-semibold tabular-nums text-[#9A3412]">
                  Elapsed: {formatClockSeconds(elapsedSeconds)}
                </span>
              </div>
            )}
          </form>
        )}
      </section>

      {error && (
        <div className="rounded-md border border-[#9A3412]/30 bg-[#9A3412]/5 px-4 py-3 text-xs text-[#9A3412]">
          {error}
        </div>
      )}

      {question.trim() && (
        <section className="border border-[#D6CEBE] rounded-lg bg-[#FBF9F5] p-6 space-y-5">
          <div
            className={`flex flex-wrap items-center justify-between gap-4 ${
              promptSectionOpen ? 'border-b border-[#E5DFD3] pb-4' : ''
            }`}
          >
            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9A3412]">
                02. Constructed Q&amp;A Prompt &amp; Auto-Router
              </p>
              <h2 className="font-serif text-xl font-semibold text-[#1C1917]">
                {promptPreview
                  ? `${promptPreview.routingSummary.targetMonthLabel} · ${promptPreview.matchedDomains.join(', ')}`
                  : promptSyncing
                    ? 'Constructing Full Prompt...'
                    : 'Auto-Routed Full Prompt'}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {promptSectionOpen && promptPreview && activePreviewBundle && (
                <>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-[#EBE5D8] rounded">
                    <button
                      type="button"
                      onClick={() => setPreviewTab('local')}
                      className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                        previewTab === 'local'
                          ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs'
                          : 'text-[#57534E] hover:text-[#1C1917]'
                      }`}
                    >
                      Local Prompt ({promptPreview.prompts.local.triggersIncluded} triggers)
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewTab('public')}
                      className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                        previewTab === 'public'
                          ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs'
                          : 'text-[#57534E] hover:text-[#1C1917]'
                      }`}
                    >
                      Public Prompt ({promptPreview.prompts.public.triggersIncluded} triggers)
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCopyCombinedPrompt(activePreviewBundle)}
                    className="inline-flex items-center gap-1.5 rounded border border-[#D6CEBE] bg-[#F3EFE6] px-3 py-1.5 text-xs font-medium text-[#1C1917] hover:bg-[#EBE5D8] whitespace-nowrap"
                  >
                    {copiedPrompt ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#14532D]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy Full Prompt
                      </>
                    )}
                  </button>
                </>
              )}

              <button
                type="button"
                aria-expanded={promptSectionOpen}
                onClick={() => setPromptSectionOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-1.5 text-xs font-medium text-[#1C1917] hover:bg-[#EBE5D8] transition-colors whitespace-nowrap"
              >
                {promptSectionOpen ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    Minimize
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    Expand
                  </>
                )}
              </button>
            </div>
          </div>

          {promptSectionOpen && (
            <>
              {promptNotice && !promptPreview && (
                <div className="rounded border border-[#E5DFD3] bg-[#F3EFE6]/60 px-4 py-3 text-xs text-[#57534E]">
                  {promptNotice}
                </div>
              )}

              {promptPreview && activePreviewBundle && (
                <>
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs bg-[#F3EFE6]/70 border border-[#E5DFD3] rounded-md p-3.5">
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#57534E]">
                        Month Resolved
                      </span>
                      <span className="font-mono text-[#1C1917]">
                        {promptPreview.routingSummary.targetMonthLabel}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#57534E]">
                        Auto-Resolved Window(s)
                      </span>
                      <span className="font-mono text-[#1C1917]">
                        {promptPreview.routingSummary.resolvedAdWindows.join(' ; ')}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#57534E]">
                        Routed Ledger JSON(s)
                      </span>
                      <span className="font-mono text-[#1C1917]">
                        {promptPreview.ledgerFilesRead.join(', ')}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#57534E]">
                        Month Direct Matches
                      </span>
                      <span className="font-mono text-[#1C1917]">
                        {promptPreview.routingSummary.monthMatchedCount} /{' '}
                        {promptPreview.totalLedgerTriggers} total
                      </span>
                    </div>
                  </div>

                  {promptPreview.routingSummary.monthCoverageNote && (
                    <div className="rounded border border-[#9A3412]/30 bg-[#9A3412]/5 px-3.5 py-2 text-xs text-[#9A3412]">
                      {promptPreview.routingSummary.monthCoverageNote}
                    </div>
                  )}

                  <div className="space-y-3">
                    <div className="space-y-1">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                        System Instruction (
                        {previewTab === 'local'
                          ? 'Local Private LLM'
                          : providerOverride === 'anthropic'
                            ? 'Public LLM · Anthropic Claude'
                            : 'Public LLM · Gemini'}
                        )
                      </span>
                      <pre className="max-h-56 overflow-auto rounded border border-[#E5DFD3] bg-[#F3EFE6]/60 p-3 text-xs font-mono whitespace-pre-wrap text-[#1C1917]">
                        {activePreviewBundle.systemInstruction}
                      </pre>
                    </div>

                    <div className="space-y-1">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                        Full User Prompt &amp; Routed Compact Ledger JSON
                      </span>
                      <pre className="max-h-[460px] overflow-auto rounded border border-[#E5DFD3] bg-[#F3EFE6]/60 p-3 text-xs font-mono whitespace-pre-wrap text-[#1C1917]">
                        {activePreviewBundle.userPrompt}
                      </pre>
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </section>
      )}

      {result && (
        <section className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] p-6 space-y-6">
          <div
            className={`flex flex-wrap items-center justify-between gap-4 ${
              resultSectionOpen ? 'border-b border-[#E5DFD3] pb-4' : ''
            }`}
          >
            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9A3412]">
                03. Timeline Resolution &amp; Full-File Answer
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#9A3412]" />
                  <span
                    className={`font-mono text-xs font-semibold uppercase ${
                      result.answer.supportedInAd ? 'text-[#14532D]' : 'text-[#9A3412]'
                    }`}
                  >
                    {result.answer.supportedInAd
                      ? 'Supported Trigger Windows Found in Ledger'
                      : 'Not Supported / Low Support in Routed Window'}
                  </span>
                </div>
                <div className="font-mono text-xs tabular-nums text-[#57534E] flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>
                    Full File Read: {result.ledgerFilesRead.join(', ')} (
                    {(result.ledgerBytesRead / 1024).toFixed(1)} KB) · {result.triggersScannedCount}/
                    {result.totalLedgerTriggers} triggers · {result.providerUsed.toUpperCase()} (
                    {result.modelUsed})
                  </span>
                  {typeof result.elapsedMs === 'number' && (
                    <span className="inline-flex items-center gap-1 font-semibold text-[#9A3412]">
                      · <Clock className="w-3 h-3" /> Time taken: {formatDurationMs(result.elapsedMs)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <button
              type="button"
              aria-expanded={resultSectionOpen}
              onClick={() => setResultSectionOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-1.5 text-xs font-medium text-[#1C1917] hover:bg-[#EBE5D8] transition-colors whitespace-nowrap shrink-0"
            >
              {resultSectionOpen ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  Minimize
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  Expand
                </>
              )}
            </button>
          </div>

          {resultSectionOpen && (
            <>

          {result.routingSummary && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs bg-[#F3EFE6]/70 border border-[#E5DFD3] rounded-md p-3.5">
              <div>
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#57534E]">
                  Target Month Resolved
                </span>
                <span className="font-mono text-[#1C1917]">
                  {result.routingSummary.targetMonthLabel} ({result.routingSummary.monthMatchedCount}{' '}
                  direct match)
                </span>
              </div>
              <div>
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#57534E]">
                  {result.routingSummary.autoRoutedDasha
                    ? 'Auto-Resolved Dasha Window(s)'
                    : 'Pinned Dasha Window'}
                </span>
                <span className="font-mono text-[#1C1917]">
                  {result.routingSummary.resolvedAdWindows.join(' ; ')}
                </span>
              </div>
              <div>
                <span className="block text-[10px] font-semibold uppercase tracking-wider text-[#57534E]">
                  {result.routingSummary.autoRoutedDomain
                    ? 'Auto-Routed Domain(s)'
                    : result.matchedDomains.length > 1
                      ? 'Hybrid Combined Domains'
                      : 'Selected Domain'}
                </span>
                <span className="font-mono text-[#1C1917]">
                  {result.matchedDomains.join(' + ')}
                </span>
              </div>
            </div>
          )}

          {result.routingSummary?.monthCoverageNote && (
            <div className="rounded border border-[#9A3412]/30 bg-[#9A3412]/5 px-3.5 py-2 text-xs text-[#9A3412]">
              {result.routingSummary.monthCoverageNote}
            </div>
          )}

          <div className="space-y-3 border-b border-[#E5DFD3] pb-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-serif text-xl font-semibold text-[#1C1917]">Verdict Summary</h2>
              <div className="font-mono text-xs text-[#57534E]">
                Domains: {result.answer.matchedDomainIds.join(', ')}
                {result.answer.matchedScenarioIds.length > 0 && (
                  <> · Scenarios: {result.answer.matchedScenarioIds.join(', ')}</>
                )}
              </div>
            </div>
            <p className="text-[15px] leading-relaxed text-[#1C1917] whitespace-pre-line">
              {result.answer.verdictSummary}
            </p>
          </div>

          {Array.isArray(result.answer.possibilitiesAndHow) &&
            result.answer.possibilitiesAndHow.length > 0 && (() => {
              const sortedOptions = sortOptionsByLikelihood(result.answer.possibilitiesAndHow);
              return (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                      Possibilities &amp; Timeline (Ordered High to Moderate Likelihood)
                    </h3>
                    <span className="font-mono text-[11px] tabular-nums text-[#57534E]">
                      {sortedOptions.length} {sortedOptions.length === 1 ? 'option' : 'options'}
                    </span>
                  </div>

                  <div className="border border-[#E5DFD3] rounded-md bg-[#FBF9F5] overflow-hidden">
                    <div className="hidden lg:grid lg:grid-cols-12 bg-[#F3EFE6]/75 border-b border-[#E5DFD3] text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                      <div className="lg:col-span-7 px-5 py-2.5">
                        Option Summary (First, Second &amp; Third Options)
                      </div>
                      <div className="lg:col-span-5 px-5 py-2.5 border-l border-[#E5DFD3]">
                        Timeline
                      </div>
                    </div>

                    <div className="divide-y divide-[#E5DFD3]">
                      {sortedOptions.map((item, idx) => {
                        const optionLabel = getOrdinalOptionLabel(idx);
                        const milestones = deriveOptionTimelineMilestones(
                          item,
                          result.answer.recommendedWindows
                        );
                        const cleanedSpan = stripPdParenthetical(item.keyWindows || '');
                        const isHigh = getLikelihoodRank(item.likelihood) === 0;

                        return (
                          <div
                            key={idx}
                            className="grid grid-cols-1 lg:grid-cols-12 items-stretch"
                          >
                            {/* Left-hand side: Option rank, likelihood & plain-English summary */}
                            <div className="lg:col-span-7 p-5 space-y-2.5">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-semibold text-[#9A3412]">{optionLabel}</span>
                                <span aria-hidden="true" className="text-[#D6CEBE]">
                                  ·
                                </span>
                                <span
                                  className={`font-mono text-[11px] font-semibold ${
                                    isHigh ? 'text-[#14532D]' : 'text-[#1C1917]'
                                  }`}
                                >
                                  Likelihood: {item.likelihood}
                                </span>
                                <span aria-hidden="true" className="text-[#D6CEBE]">
                                  ·
                                </span>
                                <span className="font-mono text-[11px] text-[#57534E]">
                                  {item.scenarioId}
                                </span>
                              </div>

                              <h4 className="font-serif text-base font-semibold text-[#1C1917] leading-snug">
                                {item.possibility}
                              </h4>

                              <p className="text-[13.5px] leading-relaxed text-[#1C1917]/90 whitespace-pre-line">
                                {item.howItWillHappen}
                              </p>
                            </div>

                            {/* Right-hand side: Clean chronological timeline dates */}
                            <div className="lg:col-span-5 p-5 bg-[#F3EFE6]/30 border-t lg:border-t-0 lg:border-l border-[#E5DFD3] flex flex-col justify-between space-y-3">
                              <div className="space-y-3">
                                <span className="lg:hidden block text-[10px] font-semibold uppercase tracking-wider text-[#57534E]">
                                  Timeline
                                </span>

                                {milestones.length > 0 ? (
                                  <ol className="space-y-2.5">
                                    {milestones.map((m, mIdx) => (
                                      <li
                                        key={mIdx}
                                        className="relative pl-4 border-l border-[#D6CEBE] space-y-0.5"
                                      >
                                        <span className="block font-mono text-xs font-semibold tabular-nums text-[#9A3412]">
                                          {m.dateWindow || 'Window TBD'}
                                        </span>
                                        {m.phaseNote && (
                                          <p className="text-xs text-[#1C1917]/85 leading-snug">
                                            {m.phaseNote}
                                          </p>
                                        )}
                                      </li>
                                    ))}
                                  </ol>
                                ) : (
                                  <p className="font-mono text-xs text-[#57534E]">
                                    No specific dates cited for this branch.
                                  </p>
                                )}
                              </div>

                              {cleanedSpan && (
                                <div className="pt-2 border-t border-[#E5DFD3]/80 font-mono text-[11px] tabular-nums text-[#57534E]">
                                  Timeline: {cleanedSpan}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })()}

          {result.answer.recommendedWindows.length > 0 && (() => {
            let breakthroughCounter = 0;
            const enrichedEvents = result.answer.recommendedWindows.map((win, idx) => {
              const pol = String(win.polarity || '').trim();
              const isBreakthrough =
                pol.toLowerCase() === 'breakthrough' ||
                (!pol && /\bbreakthrough\b/i.test(`${win.trigger} ${win.meaning}`));
              const breakthroughNumber = isBreakthrough ? ++breakthroughCounter : null;
              return {
                ...win,
                eventNo: win.eventNumber ?? idx + 1,
                polarityLabel: pol || (isBreakthrough ? 'Breakthrough' : 'Supportive'),
                isBreakthrough,
                breakthroughNumber,
              };
            });

            return (
              <div className="space-y-3 pt-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                    Events &amp; Numbered Breakthroughs From {result.ledgerFilesRead.join(', ')}
                  </h3>
                  <span className="font-mono text-[11px] tabular-nums text-[#57534E]">
                    {enrichedEvents.length} {enrichedEvents.length === 1 ? 'event' : 'events'}
                    {breakthroughCounter > 0
                      ? ` · ${breakthroughCounter} ${
                          breakthroughCounter === 1 ? 'breakthrough' : 'breakthroughs'
                        }`
                      : ''}
                  </span>
                </div>
                <div className="divide-y divide-[#E5DFD3] border border-[#E5DFD3] rounded-md bg-[#FBF9F5]">
                  {enrichedEvents.map((win, idx) => (
                    <div key={idx} className="p-4 flex items-start gap-4">
                      <span className="font-mono text-xs font-semibold tabular-nums text-[#57534E] pt-0.5 shrink-0">
                        #{String(win.eventNo).padStart(2, '0')}
                      </span>
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
                          <span className="font-semibold text-[#9A3412]">{win.dateWindow}</span>
                          <span aria-hidden="true" className="text-[#D6CEBE]">
                            ·
                          </span>
                          <span
                            className={`font-semibold ${
                              win.isBreakthrough
                                ? 'text-[#14532D]'
                                : win.polarityLabel === 'Caution' ||
                                    win.polarityLabel === 'Friction'
                                  ? 'text-[#9A3412]'
                                  : 'text-[#1E3A8A]'
                            }`}
                          >
                            {win.isBreakthrough
                              ? `Breakthrough #${win.breakthroughNumber}`
                              : win.polarityLabel}
                          </span>
                          <span aria-hidden="true" className="text-[#D6CEBE]">
                            ·
                          </span>
                          <span className="text-[#1C1917]">{win.pdLabel}</span>
                          {win.trigger && (
                            <>
                              <span aria-hidden="true" className="text-[#D6CEBE]">
                                ·
                              </span>
                              <span className="text-[#57534E]">{win.trigger}</span>
                            </>
                          )}
                          {win.corridorId && (
                            <>
                              <span aria-hidden="true" className="text-[#D6CEBE]">
                                ·
                              </span>
                              <span className="text-[#57534E]">{win.corridorId}</span>
                            </>
                          )}
                        </div>
                        <p className="text-xs leading-relaxed text-[#1C1917]/90">{win.meaning}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {result.answer.caveatsAndScenarios && (
            <div className="border-t border-[#E5DFD3] pt-4 text-xs text-[#57534E] leading-relaxed">
              <strong className="text-[#1C1917]">Scenario Nuances &amp; Caveats:</strong>{' '}
              {result.answer.caveatsAndScenarios}
            </div>
          )}
            </>
          )}
        </section>
      )}
    </div>
  );
};
