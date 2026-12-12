import React, { useEffect, useState } from 'react';
import { Calendar, Check, Clock, Copy, Eye, Send, Sparkles } from 'lucide-react';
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
  targetMonthLabel: string;
  yearMonthKeys: string[];
  isForwardLooking: boolean;
  monthMatchedCount: number;
  monthCoverageNote: string | null;
  resolvedAdWindows: string[];
  targetMode: 'local' | 'public';
}

interface PossibilityEntry {
  possibility: string;
  scenarioId: string;
  likelihood: string;
  howItWillHappen: string;
  keyWindows: string;
}

interface QaResponsePayload {
  answer: {
    verdictSummary: string;
    supportedInAd: boolean;
    matchedDomainIds: string[];
    matchedScenarioIds: string[];
    possibilitiesAndHow?: PossibilityEntry[];
    recommendedWindows: Array<{
      pdLabel: string;
      dateWindow: string;
      corridorId: string;
      trigger: string;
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
];

export const QaConsoleView: React.FC<QaConsoleViewProps> = ({
  bundle,
  settings,
  activeProfile,
  initialWindow,
  onOpenSettings,
}) => {
  const [targetMonth, setTargetMonth] = useState('');
  const [domainFilter, setDomainFilter] = useState<'auto' | DomainId>(
    initialWindow.domainId || 'auto'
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
  const [previewLoading, setPreviewLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<QaResponsePayload | null>(null);
  const [promptPreview, setPromptPreview] = useState<QaPromptPreviewPayload | null>(null);
  const [previewTab, setPreviewTab] = useState<'local' | 'public'>(
    settings.qaProvider === 'gemini' || settings.qaProvider === 'anthropic' ? 'public' : 'local'
  );
  const [copiedPrompt, setCopiedPrompt] = useState(false);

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

  const selectedMdObj =
    bundle.dashaMasterTree.mahadashas.find((m) => m.mdLord === mdLord) ||
    bundle.dashaMasterTree.mahadashas[0];

  function buildRequestPayload(previewOnly = false) {
    return {
      modelProfile: activeProfile,
      mdLord: pinDashaManually ? mdLord : 'auto',
      adLord: pinDashaManually ? adLord : 'auto',
      targetMonth: targetMonth.trim() || undefined,
      providerOverride,
      domainFilter,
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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unexpected Q&A error.');
    } finally {
      setLoading(false);
    }
  }

  async function handlePreviewPrompts() {
    if (!question.trim()) {
      setError('Enter a question first so the auto-router can resolve the target month and domain.');
      return;
    }
    setPreviewLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/profiles/${encodeURIComponent(bundle.profile.personId)}/qa`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(buildRequestPayload(true)),
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not construct Q&A prompt.');
      setPromptPreview(data as QaPromptPreviewPayload);
      setPreviewTab(providerOverride === 'private' ? 'local' : 'public');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Prompt preview error.');
    } finally {
      setPreviewLoading(false);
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

      <form
        onSubmit={handleAsk}
        className="border border-[#E5DFD3] bg-[#F3EFE6]/55 rounded-lg p-6 space-y-5"
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#9A3412]" />
                Target Month (Optional)
              </span>
              {targetMonth && (
                <button
                  type="button"
                  onClick={() => setTargetMonth('')}
                  className="text-[10px] font-medium normal-case text-[#9A3412] hover:underline"
                >
                  Clear (Auto-Detect)
                </button>
              )}
            </label>
            <input
              type="month"
              value={targetMonth}
              onChange={(e) => setTargetMonth(e.target.value)}
              className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-xs font-medium text-[#1C1917]"
            />
            <p className="text-[11px] text-[#57534E]">
              Leave blank to auto-detect the month or year written inside your question.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
              Target Domain Ledger File
            </label>
            <select
              value={domainFilter}
              onChange={(e) => setDomainFilter(e.target.value as 'auto' | DomainId)}
              className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-xs font-medium text-[#1C1917]"
            >
              <option value="auto">Auto-Route From Question</option>
              {LIFELINE_DOMAINS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.id}.json ({d.shortLabel})
                </option>
              ))}
            </select>
            <p className="text-[11px] text-[#57534E]">
              Automatically picks domain JSON(s) or scans all 7 for general month summaries.
            </p>
          </div>

          <div className="space-y-1.5">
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
                preview &amp; copy the auto-routed prompt below.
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
              <strong className="text-[#1C1917]">Private LLM</strong>, or preview &amp; copy the
              auto-routed prompt below.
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
            · Routing:{' '}
            <span className="font-mono text-[#1C1917]">
              {pinDashaManually ? `Pinned ${mdLord} > ${adLord}` : 'Auto-Route'}
            </span>
            {targetMonth ? (
              <>
                {' '}
                · Month: <span className="font-mono text-[#9A3412]">{targetMonth}</span>
              </>
            ) : null}
          </span>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={previewLoading}
              onClick={handlePreviewPrompts}
              className="inline-flex items-center gap-2 rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-4 py-2.5 text-xs font-medium text-[#1C1917] hover:bg-[#EBE5D8] disabled:opacity-60 transition-colors"
            >
              <Eye className="w-3.5 h-3.5 text-[#9A3412]" />
              {previewLoading ? 'Routing Ledgers...' : 'Preview Q&A Prompt (Local & Public)'}
            </button>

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
              <Clock className="w-4 h-4 text-[#9A3412] animate-pulse" />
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

      {error && (
        <div className="rounded-md border border-[#9A3412]/30 bg-[#9A3412]/5 px-4 py-3 text-xs text-[#9A3412]">
          {error}
        </div>
      )}

      {promptPreview && activePreviewBundle && (
        <div className="border border-[#D6CEBE] rounded-lg bg-[#FBF9F5] p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E5DFD3] pb-4">
            <div className="space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9A3412]">
                Constructed Q&amp;A Prompt &amp; Auto-Router Inspection
              </p>
              <h2 className="font-serif text-xl font-semibold text-[#1C1917]">
                {promptPreview.routingSummary.targetMonthLabel} ·{' '}
                {promptPreview.matchedDomains.join(', ')}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#EBE5D8] rounded">
                <button
                  type="button"
                  onClick={() => setPreviewTab('local')}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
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
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors ${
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
                className="inline-flex items-center gap-1.5 rounded border border-[#D6CEBE] bg-[#F3EFE6] px-3 py-1.5 text-xs font-medium text-[#1C1917] hover:bg-[#EBE5D8]"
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
            </div>
          </div>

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
                System Instruction ({previewTab === 'local' ? 'Local Private LLM' : 'Public LLM'})
              </span>
              <pre className="max-h-56 overflow-auto rounded border border-[#E5DFD3] bg-[#F3EFE6]/60 p-3 text-xs font-mono whitespace-pre-wrap text-[#1C1917]">
                {activePreviewBundle.systemInstruction}
              </pre>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                User Prompt &amp; Routed Compact Ledger JSON
              </span>
              <pre className="max-h-80 overflow-auto rounded border border-[#E5DFD3] bg-[#F3EFE6]/60 p-3 text-xs font-mono whitespace-pre-wrap text-[#1C1917]">
                {activePreviewBundle.userPrompt}
              </pre>
            </div>
          </div>
        </div>
      )}

      {result && (
        <div className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] p-6 space-y-6">
          <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[#E5DFD3] pb-4">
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
                    : 'Selected Domain'}
                </span>
                <span className="font-mono text-[#1C1917]">
                  {result.matchedDomains.join(', ')}
                </span>
              </div>
            </div>
          )}

          {result.routingSummary?.monthCoverageNote && (
            <div className="rounded border border-[#9A3412]/30 bg-[#9A3412]/5 px-3.5 py-2 text-xs text-[#9A3412]">
              {result.routingSummary.monthCoverageNote}
            </div>
          )}

          <div className="space-y-2">
            <h2 className="font-serif text-xl font-semibold text-[#1C1917]">Verdict Summary</h2>
            <p className="text-[15px] leading-relaxed text-[#1C1917]">
              {result.answer.verdictSummary}
            </p>
            <div className="font-mono text-xs text-[#57534E]">
              Domains: {result.answer.matchedDomainIds.join(', ')} · Scenarios:{' '}
              {result.answer.matchedScenarioIds.join(', ')}
            </div>
          </div>

          {Array.isArray(result.answer.possibilitiesAndHow) &&
            result.answer.possibilitiesAndHow.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                  All Possibilities &amp; How Each Will Happen (Full-File Analysis)
                </h3>
                <div className="divide-y divide-[#E5DFD3] border border-[#E5DFD3] rounded-md bg-[#F3EFE6]/35">
                  {result.answer.possibilitiesAndHow.map((item, idx) => (
                    <div key={idx} className="p-4 space-y-1.5">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="font-serif text-sm font-semibold text-[#1C1917]">
                          {item.possibility}
                        </span>
                        <span className="font-mono text-[11px] text-[#9A3412]">
                          {item.scenarioId} · Likelihood: {item.likelihood}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-[#1C1917]/90">
                        <strong className="text-[#1C1917]">How it will happen:</strong>{' '}
                        {item.howItWillHappen}
                      </p>
                      {item.keyWindows && (
                        <div className="font-mono text-[11px] text-[#57534E]">
                          Key windows: {item.keyWindows}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

          {result.answer.recommendedWindows.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                Cited PD &amp; Date Windows From {result.ledgerFilesRead.join(', ')}
              </h3>
              <div className="divide-y divide-[#E5DFD3] border border-[#E5DFD3] rounded-md">
                {result.answer.recommendedWindows.map((win, idx) => (
                  <div key={idx} className="p-4 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                      <span className="font-semibold text-[#1C1917]">{win.pdLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#9A3412]">{win.dateWindow}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#1E3A8A]">{win.trigger}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#57534E]">{win.corridorId}</span>
                    </div>
                    <p className="text-xs leading-relaxed text-[#1C1917]/90">{win.meaning}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="border-t border-[#E5DFD3] pt-4 text-xs text-[#57534E] leading-relaxed">
            <strong className="text-[#1C1917]">Scenario Nuances &amp; Caveats:</strong>{' '}
            {result.answer.caveatsAndScenarios}
          </div>
        </div>
      )}
    </div>
  );
};
