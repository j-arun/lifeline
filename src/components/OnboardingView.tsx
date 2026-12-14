import React, { useState } from 'react';
import { ArrowRight, Database, FileText, FolderOpen, Globe } from 'lucide-react';
import {
  type AppSettings,
  type ModelProfileId,
  type ProfileSummary,
} from '../shared/lifeline';

interface OnboardingViewProps {
  profiles: ProfileSummary[];
  settings: AppSettings;
  activePersonId: string | null;
  activeProfile: ModelProfileId;
  onOnboarded: (bundle: unknown, profile: ModelProfileId) => void;
  onSelectProfile: (personId: string, profile: ModelProfileId) => void;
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
  const [personId, setPersonId] = useState(activePersonId || 'NV1-XMHEB8');
  const [sourceMode, setSourceMode] = useState<'rest' | 'sample' | 'raw'>('sample');
  const [rawDumpText, setRawDumpText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resolvedPreviewUrl = settings.natalEndpointTemplate.replace(
    '{personId}',
    personId.trim() || 'NV1-XMHEB8'
  );
  const isSelfPortConflict =
    (resolvedPreviewUrl.includes('localhost:7001/api/natal/') ||
      resolvedPreviewUrl.includes('127.0.0.1:7001/api/natal/') ||
      resolvedPreviewUrl.includes('localhost:3000/api/natal/') ||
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
      onOnboarded(data, 'gemini');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unexpected onboarding error.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1200px] px-6 py-10">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 items-start">
        {/* Left Editorial Introduction & Login / Onboarding Form */}
        <div className="lg:col-span-7 space-y-8">
          <div className="space-y-3">
            <p className="text-xs font-medium tracking-widest uppercase text-[#57534E]">
              Session Login &amp; Layer 1 Onboarding · Zero PII Dictionary
            </p>
            <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-[#1C1917]">
              Sign In With Person ID
            </h1>
            <p className="text-[15px] leading-relaxed text-[#57534E] max-w-2xl">
              Enter your <span className="font-mono text-[#1C1917]">person_id</span> to load or
              build your Natal Dictionary. All MD Caches, AD Caches, and 7-Domain Ledgers are
              created once under <strong className="text-[#1C1917]">Gemini</strong> and remain
              visible everywhere across <strong className="text-[#1C1917]">Private LLM</strong>,{' '}
              <strong className="text-[#1C1917]">Gemini</strong>, and{' '}
              <strong className="text-[#1C1917]">Anthropic Claude</strong> in Downstream Q&amp;A.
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
                Person ID (Login &amp; REST Key)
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
                    That port is serving Lifeline itself. Point Settings to your external REST host,
                    or use Sample NV1-XMHEB8 / Paste NATAL_V1.
                  </p>
                )}
              </div>
            )}

            {sourceMode === 'sample' && (
              <p className="text-xs text-[#57534E] leading-relaxed">
                Uses the attached <span className="font-mono text-[#1C1917]">NATAL_V1</span> dump for{' '}
                <span className="font-mono text-[#1C1917]">NV1-XMHEB8</span> and opens the unified{' '}
                <strong className="text-[#1C1917]">Gemini</strong> artifact workspace.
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

            <div className="flex items-center justify-between pt-2 gap-4">
              <span className="text-xs text-[#57534E]">
                Session: <span className="font-mono text-[#1C1917]">{personId || '...'}</span> ·{' '}
                <strong className="text-[#1C1917]">Gemini (Unified Store)</strong>
              </span>
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-md bg-[#9A3412] px-5 py-2.5 text-sm font-medium text-[#FBF9F5] hover:bg-[#7C2D12] disabled:opacity-60 transition-colors whitespace-nowrap"
              >
                {loading ? 'Building Dictionary...' : 'Onboard & Sign In (Gemini)'}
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
              Unified Gemini Store
            </span>
          </div>

          {profiles.length === 0 ? (
            <div className="border border-dashed border-[#D6CEBE] rounded-lg p-6 text-center space-y-2">
              <FolderOpen className="w-6 h-6 mx-auto text-[#57534E]" />
              <p className="text-sm font-medium text-[#1C1917]">No profiles onboarded yet</p>
              <p className="text-xs text-[#57534E] leading-relaxed">
                Submit a <span className="font-mono">person_id</span> on the left to initialize its
                Natal Dictionary and unified Gemini cache folder.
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
                    onClick={() => onSelectProfile(p.personId, 'gemini')}
                    className={`w-full text-left p-4 transition-colors hover:bg-[#F3EFE6]/70 ${
                      isSelected ? 'bg-[#F3EFE6]' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-sm font-semibold text-[#1C1917]">
                        {p.personId}
                      </span>
                      <span className="text-xs font-medium text-[#9A3412]">
                        {isSelected ? 'Active · Gemini Store' : 'Open Profile'}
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
                        Gemini {p.cachedSummary.gemini.mdCount} MD / {p.cachedSummary.gemini.adCount}{' '}
                        AD / {p.cachedSummary.gemini.ledgerCount} Domain Ledgers
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          <div className="border border-[#E5DFD3] rounded-lg p-5 bg-[#F3EFE6]/40 space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
              Unified Gemini Ledgers &amp; 3-Engine Q&amp;A
            </h3>
            <ol className="space-y-2 text-xs text-[#57534E] leading-relaxed">
              <li>
                <strong className="text-[#1C1917]">1. Single Gemini Artifact Store:</strong> All MD
                Caches, AD Caches, and 7-Domain PD Event Ledgers are generated once under{' '}
                <span className="font-mono">Gemini</span> and visible everywhere.
              </li>
              <li>
                <strong className="text-[#1C1917]">2. 3 Q&amp;A Reasoning Engines:</strong> Once
                your 7 standalone domain ledgers (<span className="font-mono">career.json</span>,{' '}
                <span className="font-mono">relationships.json</span>, etc.) are created, query them
                in Downstream Q&amp;A with <strong className="text-[#1C1917]">Private LLM</strong>,{' '}
                <strong className="text-[#1C1917]">Gemini</strong>, or{' '}
                <strong className="text-[#1C1917]">Anthropic Claude</strong>.
              </li>
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
};
