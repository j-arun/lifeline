import React, { useEffect, useState } from 'react';
import { Check, Copy, Layers, ShieldCheck } from 'lucide-react';
import { LIFELINE_DOMAINS, type PromptBlueprintPreview } from '../shared/lifeline';
import type { LoadedProfileBundle } from './NatalAtlasView';

interface PromptBlueprintStudioProps {
  bundle: LoadedProfileBundle;
  initialWindow: { mdLord: string; adLord: string; pdLord: string };
}

export const PromptBlueprintStudio: React.FC<PromptBlueprintStudioProps> = ({
  bundle,
  initialWindow,
}) => {
  const [mdLord, setMdLord] = useState(initialWindow.mdLord);
  const [adLord, setAdLord] = useState(initialWindow.adLord);
  const [pdLord, setPdLord] = useState(initialWindow.pdLord);
  const [ageFrom, setAgeFrom] = useState('48');
  const [ageTo, setAgeTo] = useState('52');

  const [blueprints, setBlueprints] = useState<PromptBlueprintPreview[]>([]);
  const [activeLayer, setActiveLayer] = useState<'MD' | 'AD' | 'PD' | 'QA'>('MD');
  const [activeSection, setActiveSection] = useState<'prompt' | 'system' | 'schema' | 'domains'>(
    'prompt'
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const selectedMdObj =
    bundle.dashaMasterTree.mahadashas.find((m) => m.mdLord === mdLord) ||
    bundle.dashaMasterTree.mahadashas[0];
  const selectedAdObj =
    selectedMdObj?.ads.find((a) => a.adLord === adLord) || selectedMdObj?.ads[0];

  useEffect(() => {
    let cancelled = false;
    async function loadPreview() {
      setLoading(true);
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
              pdLord,
              ageFrom: Number(ageFrom),
              ageTo: Number(ageTo),
            }),
          }
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Failed to generate prompt previews.');
        if (!cancelled) setBlueprints(data.blueprints || []);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Preview error.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadPreview();
    return () => {
      cancelled = true;
    };
  }, [bundle.profile.personId, mdLord, adLord, pdLord, ageFrom, ageTo]);

  const activeBlueprint = blueprints.find((b) => b.layer === activeLayer) || blueprints[0];

  function handleCopy() {
    if (!activeBlueprint) return;
    const text =
      activeSection === 'system'
        ? activeBlueprint.systemInstruction
        : activeSection === 'schema'
          ? activeBlueprint.outputSchemaJson
          : activeBlueprint.userPrompt;
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="mx-auto max-w-[1280px] px-6 py-8 space-y-8">
      <div className="border-b border-[#E5DFD3] pb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2">
          <p className="text-xs font-medium tracking-widest uppercase text-[#9A3412]">
            4-Prompt Architecture · Hydrated From Layer 1B
          </p>
          <h1 className="font-serif text-3xl font-semibold text-[#1C1917]">
            MD, AD, PD Ledger &amp; Downstream Q&amp;A Prompts
          </h1>
          <p className="text-sm text-[#57534E] max-w-3xl leading-relaxed">
            Inspect the exact instructions and schemas used by both the{' '}
            <span className="font-mono text-[#1C1917]">Gemini</span> and{' '}
            <span className="font-mono text-[#1C1917]">Anthropic Claude</span> profiles for{' '}
            <span className="font-mono text-[#1C1917]">{bundle.profile.personId}</span>. MD Cache and
            AD Cache always exclude Moon transits to fit multi-year windows cleanly; PD Cache always
            includes Moon transits to emit the 7 standalone Event Ledger files; Q&amp;A scans the
            matched domain ledger.
          </p>
        </div>

        <div className="flex items-center gap-2 border border-[#14532D]/30 bg-[#14532D]/5 px-4 py-2.5 rounded-md text-xs text-[#14532D] shrink-0">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>Zero PII · Shared Across Gemini &amp; Anthropic Profiles</span>
        </div>
      </div>

      {/* Window & Sample Age Bracket Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 border border-[#E5DFD3] bg-[#F3EFE6]/50 rounded-lg p-4">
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
              if (nextMd?.ads[0]) {
                setAdLord(nextMd.ads[0].adLord);
                if (nextMd.ads[0].pds[0]) setPdLord(nextMd.ads[0].pds[0].pdLord);
              }
            }}
            className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-xs font-medium text-[#1C1917]"
          >
            {bundle.dashaMasterTree.mahadashas.map((m) => (
              <option key={m.index} value={m.mdLord}>
                MD #{m.index}: {m.mdLord} ({m.startDate.slice(0, 4)}–{m.endDate.slice(0, 4)})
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
            onChange={(e) => {
              const nextAd = selectedMdObj?.ads.find((a) => a.adLord === e.target.value);
              setAdLord(e.target.value);
              if (nextAd?.pds[0]) setPdLord(nextAd.pds[0].pdLord);
            }}
            className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-xs font-medium text-[#1C1917]"
          >
            {(selectedMdObj?.ads || []).map((a) => (
              <option key={a.code} value={a.adLord}>
                AD #{a.code}: {a.adLord} ({a.startDate}..{a.endDate})
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
            Pratyantardasha (PD)
          </label>
          <select
            value={pdLord}
            onChange={(e) => setPdLord(e.target.value)}
            className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-xs font-medium text-[#1C1917]"
          >
            {(selectedAdObj?.pds || []).map((p) => (
              <option key={p.index} value={p.pdLord}>
                PD #{p.index}: {p.pdLord} ({p.days}d)
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
            Preview Age From
          </label>
          <input
            type="number"
            min={0}
            max={115}
            value={ageFrom}
            onChange={(e) => setAgeFrom(e.target.value)}
            className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 font-mono text-xs tabular-nums text-[#1C1917]"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
            Preview Age To
          </label>
          <input
            type="number"
            min={0}
            max={120}
            value={ageTo}
            onChange={(e) => setAgeTo(e.target.value)}
            className="w-full rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 font-mono text-xs tabular-nums text-[#1C1917]"
          />
        </div>
      </div>

      {/* 4 Layer Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {blueprints.map((bp) => {
          const isSelected = bp.layer === activeLayer;
          return (
            <button
              key={bp.layer}
              type="button"
              onClick={() => setActiveLayer(bp.layer)}
              className={`text-left border rounded-lg p-4 transition-colors ${
                isSelected
                  ? 'border-[#9A3412] bg-[#F3EFE6]'
                  : 'border-[#E5DFD3] bg-[#FBF9F5] hover:bg-[#F3EFE6]/50'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-[#9A3412]">
                  PROMPT {bp.layer}
                </span>
                <span className="font-mono text-xs tabular-nums text-[#57534E]">
                  ~{bp.metrics.estimatedTokens.toLocaleString()} tok
                </span>
              </div>
              <h2 className="mt-1.5 font-serif text-base font-semibold text-[#1C1917]">{bp.title}</h2>
              <p className="mt-1 text-xs text-[#57534E] leading-relaxed">{bp.subtitle}</p>
              <p className="mt-2 font-mono text-[11px] text-[#1E3A8A]">{bp.transitPolicy}</p>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="border border-[#9A3412]/30 bg-[#9A3412]/5 p-4 rounded-md text-xs text-[#9A3412]">
          {error}
        </div>
      )}

      {activeBlueprint && (
        <div className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] overflow-hidden">
          <div className="border-b border-[#E5DFD3] bg-[#F3EFE6]/70 px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-1 p-1 bg-[#EBE5D8] rounded-md">
              {(
                [
                  ['prompt', 'Hydrated User Prompt'],
                  ['system', 'System Instruction'],
                  ['schema', 'Target JSON Schema'],
                  ['domains', '7 Domains / 27 Scenarios'],
                ] as const
              ).map(([sec, label]) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => setActiveSection(sec)}
                  className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    activeSection === sec
                      ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-4 text-xs text-[#57534E]">
              <span className="font-mono tabular-nums">
                {activeBlueprint.metrics.totalCharacters.toLocaleString()} chars · ~
                {activeBlueprint.metrics.estimatedTokens.toLocaleString()} tokens
              </span>
              {activeSection !== 'domains' && (
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-1.5 text-xs font-medium text-[#1C1917] hover:bg-[#EBE5D8] whitespace-nowrap"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-[#14532D]" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copied ? 'Copied' : 'Copy Text'}
                </button>
              )}
            </div>
          </div>

          <div className="p-6">
            {loading ? (
              <p className="text-xs text-[#57534E]">Assembling hydrated prompt from Layer 1...</p>
            ) : activeSection === 'domains' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {LIFELINE_DOMAINS.map((dom) => (
                  <div key={dom.id} className="border border-[#E5DFD3] rounded-md p-4 space-y-2.5">
                    <div className="flex items-baseline justify-between">
                      <h3 className="font-serif text-base font-semibold text-[#1C1917]">
                        {dom.name}
                      </h3>
                      <span className="font-mono text-xs text-[#57534E]">{dom.houses.join(', ')}</span>
                    </div>
                    <ul className="space-y-1.5 text-xs">
                      {dom.scenarios.map((sc) => (
                        <li key={sc.id} className="text-[#57534E]">
                          <span className="font-mono font-semibold text-[#9A3412]">{sc.id}</span> ·{' '}
                          <strong className="text-[#1C1917]">{sc.label}:</strong> {sc.description}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ) : (
              <pre className="max-h-[600px] overflow-auto font-mono text-xs leading-relaxed text-[#1C1917] whitespace-pre-wrap">
                {activeSection === 'system'
                  ? activeBlueprint.systemInstruction
                  : activeSection === 'schema'
                    ? activeBlueprint.outputSchemaJson
                    : activeBlueprint.userPrompt}
              </pre>
            )}
          </div>
        </div>
      )}

      <div className="border border-[#E5DFD3] rounded-lg p-5 bg-[#F3EFE6]/40 flex items-start gap-3">
        <Layers className="w-5 h-5 text-[#1E3A8A] shrink-0 mt-0.5" />
        <div className="space-y-1 text-xs text-[#57534E] leading-relaxed">
          <p className="font-semibold text-[#1C1917]">
            MD/AD Exclude Moon · PD Event Ledgers Always Include Moon
          </p>
          <p>
            Multi-year AD transits are fetched in ≤12-month chunks and stripped of{' '}
            <span className="font-mono text-[#1C1917]">[LUNAR]</span> and Moon triggers so MD Cache
            and AD Cache always exclude Moon transits. One-time MD and AD Caches lock per profile,
            while PD Cache restores full Moon transits to generate the 7 standalone Event Ledger
            JSON files for Downstream Q&amp;A.
          </p>
        </div>
      </div>
    </div>
  );
};
