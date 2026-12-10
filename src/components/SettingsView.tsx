import React, { useState } from 'react';
import { Check, Save } from 'lucide-react';
import type { AppSettings } from '../shared/lifeline';

interface SettingsViewProps {
  settings: AppSettings;
  onSaved: (next: AppSettings) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ settings, onSaved }) => {
  const [natalUrl, setNatalUrl] = useState(settings.natalEndpointTemplate);
  const [transitUrl, setTransitUrl] = useState(settings.transitEndpointTemplate);
  const [chunkMonths, setChunkMonths] = useState(String(settings.maxMonthsPerTransitChunk));

  const [geminiModel, setGeminiModel] = useState(settings.geminiModel);
  const [anthropicModel, setAnthropicModel] = useState(settings.anthropicModel);
  const [anthropicBaseUrl, setAnthropicBaseUrl] = useState(settings.anthropicBaseUrl);
  const [anthropicApiKey, setAnthropicApiKey] = useState('');

  const [qaProvider, setQaProvider] = useState<'gemini' | 'anthropic' | 'private'>(
    settings.qaProvider
  );
  const [privateUrl, setPrivateUrl] = useState(settings.privateLlmBaseUrl);
  const [privateModel, setPrivateModel] = useState(settings.privateLlmModel);
  const [privateHeader, setPrivateHeader] = useState(settings.privateLlmAuthHeaderName);
  const [privateToken, setPrivateToken] = useState('');

  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          natalEndpointTemplate: natalUrl.trim(),
          transitEndpointTemplate: transitUrl.trim(),
          maxMonthsPerTransitChunk: Number(chunkMonths),
          geminiModel,
          anthropicModel: anthropicModel.trim(),
          anthropicBaseUrl: anthropicBaseUrl.trim(),
          anthropicApiKey: anthropicApiKey.trim() || undefined,
          qaProvider,
          privateLlmBaseUrl: privateUrl.trim(),
          privateLlmModel: privateModel.trim(),
          privateLlmAuthHeaderName: privateHeader.trim(),
          privateLlmAuthToken: privateToken.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update settings.');
      setAnthropicApiKey('');
      setPrivateToken('');
      onSaved(data);
      setStatusMsg('Settings saved on server.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-[960px] px-6 py-10 space-y-8">
      <div className="space-y-2 border-b border-[#E5DFD3] pb-5">
        <p className="text-xs font-medium tracking-widest uppercase text-[#57534E]">
          Server Endpoints & Dual-Profile Configuration
        </p>
        <h1 className="font-serif text-3xl font-semibold text-[#1C1917]">App Settings</h1>
        <p className="text-sm text-[#57534E]">
          Configure external Natal &amp; Transit REST templates, chunk window cap, Dual-Profile
          models (Gemini &amp; Anthropic), and Downstream Q&amp;A Private LLM routing.
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-8">
        {/* 01. REST Endpoints */}
        <section className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] p-6 space-y-5">
          <h2 className="font-serif text-lg font-semibold text-[#1C1917]">
            01. External REST Endpoints
          </h2>

          <div className="space-y-2">
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
              Natal Footprint REST Endpoint Template
            </label>
            <input
              type="url"
              required
              value={natalUrl}
              onChange={(e) => setNatalUrl(e.target.value)}
              className="w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-3.5 py-2.5 font-mono text-xs text-[#1C1917] focus:border-[#9A3412] focus:outline-none"
            />
            <p className="text-xs text-[#57534E]">
              Placeholder: <span className="font-mono text-[#1C1917]">{'{personId}'}</span>
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-5">
            <div className="sm:col-span-9 space-y-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                Transit Ephemeris REST Endpoint Template
              </label>
              <input
                type="url"
                required
                value={transitUrl}
                onChange={(e) => setTransitUrl(e.target.value)}
                className="w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-3.5 py-2.5 font-mono text-xs text-[#1C1917] focus:border-[#9A3412] focus:outline-none"
              />
              <p className="text-xs text-[#57534E]">
                Placeholders: <span className="font-mono text-[#1C1917]">{'{personId}'}</span> ·{' '}
                <span className="font-mono text-[#1C1917]">{'{from}'}</span> ·{' '}
                <span className="font-mono text-[#1C1917]">{'{to}'}</span>
              </p>
            </div>

            <div className="sm:col-span-3 space-y-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                Max Chunk (Months)
              </label>
              <input
                type="number"
                min={1}
                max={12}
                required
                value={chunkMonths}
                onChange={(e) => setChunkMonths(e.target.value)}
                className="w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-3.5 py-2.5 font-mono text-xs tabular-nums text-[#1C1917] focus:border-[#9A3412] focus:outline-none"
              />
              <p className="text-[11px] text-[#57534E]">Capped at 12 months per call</p>
            </div>
          </div>
        </section>

        {/* 02. Dual-Profile Models */}
        <section className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] p-6 space-y-6">
          <h2 className="font-serif text-lg font-semibold text-[#1C1917]">
            02. Dual Cache Profiles (Gemini vs. Anthropic)
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="border border-[#E5DFD3] rounded-md p-4 space-y-3 bg-[#F3EFE6]/40">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9A3412]">
                Gemini Cache Profile
              </h3>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#57534E]">Gemini Model Alias</label>
                <select
                  value={geminiModel}
                  onChange={(e) => setGeminiModel(e.target.value)}
                  className="w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 font-mono text-xs text-[#1C1917]"
                >
                  <option value="gemini-4-hydrogen">gemini-4-hydrogen (Default Fast Reasoning)</option>
                  <option value="gemini-4-neon">gemini-4-neon (High Complexity)</option>
                </select>
              </div>
              <p className="text-xs text-[#57534E] leading-relaxed">
                Runs server-side via the <span className="font-mono">@google/genai</span> SDK using the
                workspace environment credentials.
              </p>
            </div>

            <div className="border border-[#E5DFD3] rounded-md p-4 space-y-3 bg-[#F3EFE6]/40">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#1E3A8A]">
                Anthropic Cache Profile
              </h3>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#57534E]">Anthropic Model</label>
                <input
                  type="text"
                  value={anthropicModel}
                  onChange={(e) => setAnthropicModel(e.target.value)}
                  placeholder="claude-sonnet-4-5"
                  className="w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 font-mono text-xs text-[#1C1917]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#57534E]">
                  Anthropic Messages Endpoint
                </label>
                <input
                  type="url"
                  value={anthropicBaseUrl}
                  onChange={(e) => setAnthropicBaseUrl(e.target.value)}
                  className="w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 font-mono text-xs text-[#1C1917]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#57534E]">
                  Server Anthropic Token / Key (Optional if ANTHROPIC_API_KEY env is set)
                </label>
                <input
                  type="password"
                  value={anthropicApiKey}
                  onChange={(e) => setAnthropicApiKey(e.target.value)}
                  placeholder={
                    settings.anthropicHasApiKey
                      ? 'Configured on server (leave blank to keep)'
                      : 'Enter sk-ant-... or proxy token'
                  }
                  className="w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 font-mono text-xs text-[#1C1917]"
                />
              </div>
            </div>
          </div>
        </section>

        {/* 03. Downstream Runtime Q&A Default Engine */}
        <section className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] p-6 space-y-5">
          <h2 className="font-serif text-lg font-semibold text-[#1C1917]">
            03. Downstream Runtime Q&amp;A Engine (Public or Private LLM)
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1 bg-[#EBE5D8] rounded-md">
            {(
              [
                ['gemini', 'Public: Gemini'],
                ['anthropic', 'Public: Anthropic'],
                ['private', 'Private LLM (OpenAI-Compatible)'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setQaProvider(id)}
                className={`px-3 py-2 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  qaProvider === id
                    ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="space-y-4 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                  Private LLM Base URL (OpenAI /chat/completions)
                </label>
                <input
                  type="url"
                  value={privateUrl}
                  onChange={(e) => setPrivateUrl(e.target.value)}
                  placeholder="https://llm.internal.example/v1/chat/completions"
                  className="w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-3.5 py-2 font-mono text-xs text-[#1C1917]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                  Private Model Identifier
                </label>
                <input
                  type="text"
                  value={privateModel}
                  onChange={(e) => setPrivateModel(e.target.value)}
                  placeholder="qwen-32b-instruct"
                  className="w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-3.5 py-2 font-mono text-xs text-[#1C1917]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                  Auth Header Name
                </label>
                <input
                  type="text"
                  value={privateHeader}
                  onChange={(e) => setPrivateHeader(e.target.value)}
                  className="w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-3.5 py-2 font-mono text-xs text-[#1C1917]"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                  Optional Private Auth Token
                </label>
                <input
                  type="password"
                  value={privateToken}
                  onChange={(e) => setPrivateToken(e.target.value)}
                  placeholder={
                    settings.privateLlmHasAuthToken
                      ? 'Stored on server (leave blank to keep)'
                      : 'Optional bearer token'
                  }
                  className="w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-3.5 py-2 font-mono text-xs text-[#1C1917]"
                />
              </div>
            </div>
          </div>
        </section>

        {error && (
          <div className="rounded-md border border-[#9A3412]/30 bg-[#9A3412]/5 px-4 py-3 text-xs text-[#9A3412]">
            {error}
          </div>
        )}

        {statusMsg && (
          <div className="flex items-center gap-2 rounded-md border border-[#14532D]/30 bg-[#14532D]/5 px-4 py-3 text-xs text-[#14532D]">
            <Check className="w-4 h-4" />
            <span>{statusMsg}</span>
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-md bg-[#9A3412] px-5 py-2.5 text-sm font-medium text-[#FBF9F5] hover:bg-[#7C2D12] disabled:opacity-60 transition-colors"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  );
};
