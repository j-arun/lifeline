import React, { useState } from 'react';
import { Send, Sparkles } from 'lucide-react';
import {
  getModelProfileLabel,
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

interface QaResponsePayload {
  answer: {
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
  };
  modelUsed: string;
  providerUsed: string;
  sourceProfile: ModelProfileId;
  matchedDomains: string[];
  ledgerFilesRead: string[];
  ledgerBytesRead: number;
  triggersScannedCount: number;
  totalLedgerTriggers: number;
}

const PRESET_QUESTIONS = [
  'I resigned from my job during this PD/AD. What is the timeline when I will get a new job back, or does this AD not support it?',
  'Will romance, marriage, or a committed relationship happen during this AD, and which dates stand out?',
  'What property acquisition, relocation, or legal risk windows appear across all PDs in this AD?',
];

export const QaConsoleView: React.FC<QaConsoleViewProps> = ({
  bundle,
  settings,
  activeProfile,
  initialWindow,
  onOpenSettings,
}) => {
  const [mdLord, setMdLord] = useState(initialWindow.mdLord);
  const [adLord, setAdLord] = useState(initialWindow.adLord);
  const [providerOverride, setProviderOverride] = useState<'private' | 'gemini'>(
    settings.qaProvider === 'gemini' ? 'gemini' : 'private'
  );
  const [domainFilter, setDomainFilter] = useState<'auto' | DomainId>(
    initialWindow.domainId || 'auto'
  );
  const [question, setQuestion] = useState(PRESET_QUESTIONS[0]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<QaResponsePayload | null>(null);

  const selectedMdObj =
    bundle.dashaMasterTree.mahadashas.find((m) => m.mdLord === mdLord) ||
    bundle.dashaMasterTree.mahadashas[0];

  const profileLabel = getModelProfileLabel(activeProfile);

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
          body: JSON.stringify({
            modelProfile: activeProfile,
            mdLord,
            adLord,
            providerOverride,
            domainFilter,
            question,
          }),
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

  return (
    <div className="mx-auto max-w-[1180px] px-6 py-8 space-y-8">
      <div className="border-b border-[#E5DFD3] pb-6 space-y-2">
        <p className="text-xs font-medium tracking-widest uppercase text-[#9A3412]">
          {bundle.profile.personId} · Logged-In Cache Profile: {profileLabel}
        </p>
        <h1 className="font-serif text-3xl font-semibold text-[#1C1917]">
          Downstream Q&amp;A (Per-Domain Ledger Routing)
        </h1>
        <p className="text-sm text-[#57534E] max-w-3xl leading-relaxed">
          Routes each question strictly to its standalone domain ledger file (e.g.,{' '}
          <span className="font-mono text-[#1C1917]">career.json</span> or{' '}
          <span className="font-mono text-[#1C1917]">relationships.json</span>) inside your{' '}
          <strong className="text-[#1C1917]">{profileLabel}</strong> cache so Private and Public
          LLMs reason accurately without reading a bloated 7-domain dump.
        </p>
      </div>

      <form
        onSubmit={handleAsk}
        className="border border-[#E5DFD3] bg-[#F3EFE6]/55 rounded-lg p-6 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
              Mahadasha (MD)
            </label>
            <select
              value={mdLord}
              onChange={(e) => {
                const nextMd = bundle.dashaMasterTree.mahadashas.find(
                  (m) => m.mdLord === e.target.value
                );
                setMdLord(e.target.value);
                if (nextMd?.ads[0]) setAdLord(nextMd.ads[0].adLord);
              }}
              className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-xs font-medium"
            >
              {bundle.dashaMasterTree.mahadashas.map((m) => (
                <option key={m.index} value={m.mdLord}>
                  MD #{m.index}: {m.mdLord}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
              Antardasha (AD)
            </label>
            <select
              value={adLord}
              onChange={(e) => setAdLord(e.target.value)}
              className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-xs font-medium"
            >
              {(selectedMdObj?.ads || []).map((a) => (
                <option key={a.code} value={a.adLord}>
                  {a.adLord} ({a.startDate}..{a.endDate})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
              Target Domain Ledger File
            </label>
            <select
              value={domainFilter}
              onChange={(e) => setDomainFilter(e.target.value as 'auto' | DomainId)}
              className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-xs font-medium"
            >
              <option value="auto">Auto-Route From Question</option>
              {LIFELINE_DOMAINS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.id}.json ({d.shortLabel})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
              Downstream Q&amp;A Engine
            </label>
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#EBE5D8] rounded">
              <button
                type="button"
                onClick={() => setProviderOverride('private')}
                className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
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
                className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  providerOverride === 'gemini'
                    ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                Gemini
              </button>
            </div>
          </div>
        </div>

        {providerOverride === 'private' &&
          (!settings.privateLlmBaseUrl || !settings.privateLlmModel) && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3.5 py-2.5 text-xs text-[#57534E]">
              <span>
                <strong className="text-[#1C1917]">Private LLM (Default):</strong> Configure your
                Private LLM Base URL and Model in Settings, or switch to{' '}
                <strong className="text-[#1C1917]">Gemini</strong> on demand.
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

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
              Ask Downstream Q&amp;A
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
            placeholder="Ask a direct life question..."
            className="w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] p-3 text-sm text-[#1C1917] focus:border-[#9A3412] focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-between">
          <span className="text-xs text-[#57534E]">
            Source cache: <strong className="text-[#1C1917]">{profileLabel}</strong> · Window:{' '}
            <span className="font-mono text-[#1C1917]">
              {mdLord} &gt; {adLord}
            </span>
          </span>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-md bg-[#9A3412] px-5 py-2.5 text-sm font-medium text-[#FBF9F5] hover:bg-[#7C2D12] disabled:opacity-60 transition-colors"
          >
            <Send className="w-4 h-4" />
            {loading ? 'Reading Domain Ledger...' : 'Resolve Timeline'}
          </button>
        </div>
      </form>

      {error && (
        <div className="rounded-md border border-[#9A3412]/30 bg-[#9A3412]/5 px-4 py-3 text-xs text-[#9A3412]">
          {error}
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
                  ? 'Supported Trigger Windows Found in AD'
                  : 'Not Supported / Low Support in Selected AD'}
              </span>
            </div>
            <div className="font-mono text-xs tabular-nums text-[#57534E]">
              Read: {result.ledgerFilesRead.join(', ')} ({(result.ledgerBytesRead / 1024).toFixed(1)} KB) ·{' '}
              {result.triggersScannedCount}/{result.totalLedgerTriggers} triggers ·{' '}
              {result.providerUsed.toUpperCase()} ({result.modelUsed})
            </div>
          </div>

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
