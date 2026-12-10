import React, { useState } from 'react';
import { Send, Sparkles } from 'lucide-react';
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
  initialProfile: ModelProfileId;
  initialWindow: { mdLord: string; adLord: string };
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
  triggersScannedCount: number;
  totalLedgerTriggers: number;
}

const PRESET_QUESTIONS = [
  'I resigned from my job during this PD/AD. What is the timeline when I will get a new job back, or does this AD not support it?',
  'Will I get married or form a committed partnership during this AD, and which dates stand out?',
  'What property acquisition, relocation, or legal risk windows appear across all PDs in this AD?',
];

export const QaConsoleView: React.FC<QaConsoleViewProps> = ({
  bundle,
  settings,
  initialProfile,
  initialWindow,
}) => {
  const [sourceProfile, setSourceProfile] = useState<ModelProfileId>(initialProfile);
  const [mdLord, setMdLord] = useState(initialWindow.mdLord);
  const [adLord, setAdLord] = useState(initialWindow.adLord);
  const [providerOverride, setProviderOverride] = useState<'gemini' | 'anthropic' | 'private'>(
    settings.qaProvider
  );
  const [domainFilter, setDomainFilter] = useState<'auto' | DomainId>('auto');
  const [question, setQuestion] = useState(PRESET_QUESTIONS[0]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<QaResponsePayload | null>(null);

  const selectedMdObj =
    bundle.dashaMasterTree.mahadashas.find((m) => m.mdLord === mdLord) ||
    bundle.dashaMasterTree.mahadashas[0];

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
            modelProfile: sourceProfile,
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
          {bundle.profile.personId} · Downstream Runtime Q&amp;A Engine
        </p>
        <h1 className="font-serif text-3xl font-semibold text-[#1C1917]">
          Query the All-PD Event-Trigger Ledger
        </h1>
        <p className="text-sm text-[#57534E] max-w-3xl leading-relaxed">
          Reads the cached <span className="font-mono text-[#1C1917]">Gemini</span> or{' '}
          <span className="font-mono text-[#1C1917]">Anthropic</span> Event-Trigger Ledger across{' '}
          <strong className="text-[#1C1917]">all PDs inside the selected AD</strong> and grounds
          every answer using either Public LLMs (Gemini / Anthropic) or your Custom Private LLM.
        </p>
      </div>

      <form
        onSubmit={handleAsk}
        className="border border-[#E5DFD3] bg-[#F3EFE6]/55 rounded-lg p-6 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
              Source Ledger Profile
            </label>
            <select
              value={sourceProfile}
              onChange={(e) => setSourceProfile(e.target.value as ModelProfileId)}
              className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-xs font-medium"
            >
              <option value="gemini">Gemini Cache Ledger</option>
              <option value="anthropic">Anthropic Cache Ledger</option>
            </select>
          </div>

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
              Runtime Q&amp;A LLM
            </label>
            <select
              value={providerOverride}
              onChange={(e) =>
                setProviderOverride(e.target.value as 'gemini' | 'anthropic' | 'private')
              }
              className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-xs font-medium"
            >
              <option value="gemini">Public: Gemini</option>
              <option value="anthropic">Public: Anthropic</option>
              <option value="private">Custom Private LLM</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
              Domain Scope
            </label>
            <select
              value={domainFilter}
              onChange={(e) => setDomainFilter(e.target.value as 'auto' | DomainId)}
              className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-xs font-medium"
            >
              <option value="auto">Auto-Detect From Question</option>
              {LIFELINE_DOMAINS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
              Ask Downstream Q&amp;A
            </label>
            <div className="flex flex-wrap gap-2">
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
            placeholder="Ask a direct life question across the entire AD ledger..."
            className="w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] p-3 text-sm text-[#1C1917] focus:border-[#9A3412] focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-between">
          <span className="text-xs text-[#57534E]">
            Scans all PDs inside <span className="font-mono text-[#1C1917]">{mdLord} &gt; {adLord}</span>
          </span>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-md bg-[#9A3412] px-5 py-2.5 text-sm font-medium text-[#FBF9F5] hover:bg-[#7C2D12] disabled:opacity-60 transition-colors"
          >
            <Send className="w-4 h-4" />
            {loading ? 'Scanning Ledger...' : 'Resolve Timeline'}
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
              {result.providerUsed.toUpperCase()} ({result.modelUsed}) · Ledger:{' '}
              {result.sourceProfile.toUpperCase()} · {result.triggersScannedCount}/
              {result.totalLedgerTriggers} triggers scanned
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
                Cited PD &amp; Date Windows From Event-Trigger Ledger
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
