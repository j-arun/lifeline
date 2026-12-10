import React, { useState } from 'react';
import { ArrowRight, Database, FileText, FolderOpen, Globe } from 'lucide-react';
import type { AppSettings, ProfileSummary } from '../shared/lifeline';

interface OnboardingViewProps {
  profiles: ProfileSummary[];
  settings: AppSettings;
  activePersonId: string | null;
  onOnboarded: (bundle: unknown) => void;
  onSelectProfile: (personId: string) => void;
  onOpenSettings: () => void;
}

export const OnboardingView: React.FC<OnboardingViewProps> = ({
  profiles,
  settings,
  activePersonId,
  onOnboarded,
  onSelectProfile,
  onOpenSettings,
}) => {
  const [personId, setPersonId] = useState('NV1-XMHEB8');
  const [sourceMode, setSourceMode] = useState<'rest' | 'sample' | 'raw'>('sample');
  const [rawDumpText, setRawDumpText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resolvedPreviewUrl = settings.natalEndpointTemplate.replace(
    '{personId}',
    personId.trim() || 'NV1-XMHEB8'
  );
  const isSelfPortConflict =
    (resolvedPreviewUrl.includes('localhost:3000/api/natal/') ||
      resolvedPreviewUrl.includes('127.0.0.1:3000/api/natal/')) &&
    sourceMode === 'rest';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/profiles/onboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          personId: personId.trim(),
          sourceMode,
          rawDumpText: sourceMode === 'raw' ? rawDumpText : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to onboard profile.');
      }
      onOnboarded(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unexpected onboarding error.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1200px] px-6 py-10">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 items-start">
        {/* Left Editorial Introduction & Person ID Onboarding Form */}
        <div className="lg:col-span-7 space-y-8">
          <div className="space-y-3">
            <p className="text-xs font-medium tracking-widest uppercase text-[#57534E]">
              Layer 1 Onboarding · Timeless Natal Dictionary
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-[#1C1917]">
              Onboard a Person ID & Build the Natal Footprint Dictionary
            </h1>
            <p className="text-[15px] leading-relaxed text-[#57534E] max-w-2xl">
              Enter only a <span className="font-mono text-[#1C1917]">person_id</span>. Lifeline provisions an
              isolated server folder with dual <span className="font-mono text-[#1C1917]">Gemini</span> and{' '}
              <span className="font-mono text-[#1C1917]">Anthropic</span> cache directories, computes every
              missing divisional chart across <span className="font-mono text-[#1C1917]">D1–D144</span>, and
              stores zero PII. Age brackets are entered later per MD and AD cache run.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="border border-[#E5DFD3] bg-[#F3EFE6]/60 rounded-lg p-6 sm:p-8 space-y-6"
          >
            <div className="space-y-2">
              <label
                htmlFor="personId"
                className="block text-xs font-semibold uppercase tracking-wider text-[#57534E]"
              >
                Person ID (Login & REST Lookup Key)
              </label>
              <input
                id="personId"
                type="text"
                required
                value={personId}
                onChange={(e) => setPersonId(e.target.value)}
                placeholder="NV1-XMHEB8"
                className="w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-3.5 py-2.5 font-mono text-sm text-[#1C1917] focus:border-[#9A3412] focus:outline-none"
              />
            </div>

            <div className="space-y-2.5">
              <span className="block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                Natal Footprint Source
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1 bg-[#EBE5D8] rounded-md">
                <button
                  type="button"
                  onClick={() => setSourceMode('sample')}
                  className={`flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    sourceMode === 'sample'
                      ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  <Database className="w-3.5 h-3.5" />
                  Sample NV1-XMHEB8
                </button>
                <button
                  type="button"
                  onClick={() => setSourceMode('rest')}
                  className={`flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    sourceMode === 'rest'
                      ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  <Globe className="w-3.5 h-3.5" />
                  REST Endpoint
                </button>
                <button
                  type="button"
                  onClick={() => setSourceMode('raw')}
                  className={`flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    sourceMode === 'raw'
                      ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  Paste NATAL_V1
                </button>
              </div>
            </div>

            {sourceMode === 'rest' && (
              <div className="rounded-md border border-[#E5DFD3] bg-[#FBF9F5] p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-4">
                  <span className="font-semibold text-[#57534E] uppercase tracking-wider">
                    Configured Endpoint Target
                  </span>
                  <button
                    type="button"
                    onClick={onOpenSettings}
                    className="text-[#9A3412] font-medium hover:underline whitespace-nowrap"
                  >
                    Change in Settings
                  </button>
                </div>
                <p className="font-mono text-[#1C1917] break-all">{resolvedPreviewUrl}</p>
                {isSelfPortConflict && (
                  <p className="text-[#9A3412] leading-relaxed">
                    Port 3000 is serving Lifeline itself. Point Settings to your external REST host,
                    or use Sample NV1-XMHEB8 / Paste NATAL_V1.
                  </p>
                )}
              </div>
            )}

            {sourceMode === 'sample' && (
              <p className="text-xs text-[#57534E] leading-relaxed">
                Uses the attached <span className="font-mono text-[#1C1917]">NATAL_V1</span> dump for{' '}
                <span className="font-mono text-[#1C1917]">NV1-XMHEB8</span> to initialize Layer 1B
                charts, D1–D144 Vargas, and dual cache folders immediately.
              </p>
            )}

            {sourceMode === 'raw' && (
              <div className="space-y-2">
                <label
                  htmlFor="rawDump"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#57534E]"
                >
                  Plain-Text NATAL_V1 Dump
                </label>
                <textarea
                  id="rawDump"
                  rows={6}
                  value={rawDumpText}
                  onChange={(e) => setRawDumpText(e.target.value)}
                  placeholder="=== COMPLETE NATAL HOROSCOPE DUMP (PII-REDACTED / LLM-COMPATIBLE) ==="
                  className="w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] p-3 font-mono text-xs text-[#1C1917] focus:border-[#9A3412] focus:outline-none"
                />
              </div>
            )}

            {error && (
              <div className="rounded-md border border-[#9A3412]/30 bg-[#9A3412]/5 px-4 py-3 text-xs text-[#9A3412]">
                {error}
              </div>
            )}

            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-[#57534E]">
                Folder: <span className="font-mono text-[#1C1917]">data/profiles/{personId || '...'}</span>
              </span>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-md bg-[#9A3412] px-5 py-2.5 text-sm font-medium text-[#FBF9F5] hover:bg-[#7C2D12] disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                {loading ? 'Building Dictionary...' : 'Create Natal Dictionary'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        </div>

        {/* Right Column: Existing Server Profile Folders */}
        <div className="lg:col-span-5 space-y-5">
          <div className="flex items-baseline justify-between border-b border-[#E5DFD3] pb-3">
            <h2 className="font-serif text-xl font-semibold text-[#1C1917]">
              Saved Dictionary Folders
            </h2>
            <span className="font-mono text-xs tabular-nums text-[#57534E]">
              {profiles.length} {profiles.length === 1 ? 'profile' : 'profiles'}
            </span>
          </div>

          {profiles.length === 0 ? (
            <div className="border border-dashed border-[#D6CEBE] rounded-lg p-6 text-center space-y-2">
              <FolderOpen className="w-6 h-6 mx-auto text-[#57534E]" />
              <p className="text-sm font-medium text-[#1C1917]">No profiles onboarded yet</p>
              <p className="text-xs text-[#57534E] leading-relaxed">
                Submit a <span className="font-mono">person_id</span> on the left to initialize its
                Layer 1 Natal Dictionary and Gemini/Anthropic cache directories.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E5DFD3] border border-[#E5DFD3] rounded-lg bg-[#FBF9F5]">
              {profiles.map((p) => {
                const isSelected = p.personId === activePersonId;
                return (
                  <button
                    key={p.personId}
                    type="button"
                    onClick={() => onSelectProfile(p.personId)}
                    className={`w-full text-left p-4 transition-colors hover:bg-[#F3EFE6]/70 ${
                      isSelected ? 'bg-[#F3EFE6]' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-sm font-semibold text-[#1C1917]">
                        {p.personId}
                      </span>
                      <span className="text-xs font-medium text-[#9A3412]">
                        {isSelected ? 'Active Session' : 'Open Profile'}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#57534E]">
                      <span>{p.birthLagnaLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>Moon {p.birthRashiLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>{p.birthStarLabel}</span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono tabular-nums text-[#57534E]">
                      <span>{p.totalVargas} Vargas</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Gemini {p.cachedSummary.gemini.mdCount} MD / {p.cachedSummary.gemini.adCount} AD /{' '}
                        {p.cachedSummary.gemini.ledgerCount} Ledger
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Anthropic {p.cachedSummary.anthropic.mdCount} MD / {p.cachedSummary.anthropic.adCount} AD /{' '}
                        {p.cachedSummary.anthropic.ledgerCount} Ledger
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <div className="border border-[#E5DFD3] rounded-lg p-5 bg-[#F3EFE6]/40 space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
              Dual-Profile Workbench Architecture
            </h3>
            <ol className="space-y-2 text-xs text-[#57534E] leading-relaxed">
              <li>
                <strong className="text-[#1C1917]">1. Timeless Natal Layer:</strong> Onboard{' '}
                <span className="font-mono">person_id</span> once; compute D1–D144 Vargas &amp; Bhava
                Chalit cusp Padas with zero PII.
              </li>
              <li>
                <strong className="text-[#1C1917]">2. MD &amp; AD Caches (No Moon):</strong> Supply Age
                From/To per MD or AD under either <span className="font-mono">Gemini</span> or{' '}
                <span className="font-mono">Anthropic</span>, stripping Moon from multi-year transits.
              </li>
              <li>
                <strong className="text-[#1C1917]">3. All-PD Ledger &amp; Q&amp;A:</strong> Restore Moon
                across all 9 PDs in an AD, then query the complete event dictionary via Gemini,
                Anthropic, or your Private LLM.
              </li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
};
