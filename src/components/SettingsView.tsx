import React, { useCallback, useEffect, useState } from 'react';
import { Check, RefreshCw, Save, Server } from 'lucide-react';
import type { AppSettings } from '../shared/lifeline';

interface SettingsViewProps {
  settings: AppSettings;
  onSaved: (next: AppSettings) => void;
}

interface OllamaDiscoveredModel {
  name: string;
  sizeBytes?: number;
  family?: string;
  parameterSize?: string;
  isRunning: boolean;
  expiresAt?: string;
  source: 'ollama-ps' | 'ollama-tags' | 'openai-models';
}

interface OllamaDiscoveryResponse {
  reachable: boolean;
  resolvedOrigin?: string;
  completionEndpoint?: string;
  runningModels: OllamaDiscoveredModel[];
  installedModels: OllamaDiscoveredModel[];
  allModels: OllamaDiscoveredModel[];
  error?: string;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(1)} GB`;
  return `${Math.round(bytes / (1024 * 1024))} MB`;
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
  const [privateUrl, setPrivateUrl] = useState(
    settings.privateLlmBaseUrl || 'http://localhost:11434'
  );
  const [privateModel, setPrivateModel] = useState(settings.privateLlmModel);
  const [customModelMode, setCustomModelMode] = useState(false);
  const [privateHeader, setPrivateHeader] = useState(settings.privateLlmAuthHeaderName);
  const [privateToken, setPrivateToken] = useState('');

  const [ollamaDiscovery, setOllamaDiscovery] = useState<OllamaDiscoveryResponse | null>(null);
  const [loadingOllama, setLoadingOllama] = useState(false);

  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadOllamaModels = useCallback(
    async (targetUrl?: string) => {
      const urlToProbe = (targetUrl ?? privateUrl).trim() || 'http://localhost:11434';
      setLoadingOllama(true);
      try {
        const res = await fetch('/api/ollama/models', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            baseUrl: urlToProbe,
            authHeaderName: privateHeader.trim() || undefined,
            authToken: privateToken.trim() || undefined,
          }),
        });
        const data = (await res.json()) as OllamaDiscoveryResponse;
        setOllamaDiscovery(data);

        if (data.reachable && data.allModels.length > 0) {
          setPrivateModel((prev) => {
            if (prev && data.allModels.some((m) => m.name === prev)) {
              setCustomModelMode(false);
              return prev;
            }
            if (!prev) {
              setCustomModelMode(false);
              return data.runningModels[0]?.name || data.allModels[0].name;
            }
            return prev;
          });
        }
      } catch (err) {
        setOllamaDiscovery({
          reachable: false,
          runningModels: [],
          installedModels: [],
          allModels: [],
          error: err instanceof Error ? err.message : 'Failed to load Ollama models.',
        });
      } finally {
        setLoadingOllama(false);
      }
    },
    [privateHeader, privateToken, privateUrl]
  );

  useEffect(() => {
    loadOllamaModels(settings.privateLlmBaseUrl || 'http://localhost:11434');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveAllSettings() {
    setSaving(true);
    setError(null);
    setStatusMsg(null);
    try {
      const normalizedPrivateUrl = privateUrl.trim() || 'http://localhost:11434';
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
          privateLlmBaseUrl: normalizedPrivateUrl,
          privateLlmModel: privateModel.trim(),
          privateLlmAuthHeaderName: privateHeader.trim(),
          privateLlmAuthToken: privateToken.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update settings.');
      setAnthropicApiKey('');
      setPrivateToken('');
      setPrivateUrl(data.privateLlmBaseUrl || normalizedPrivateUrl);
      onSaved(data);
      setStatusMsg(
        data.privateLlmModel
          ? `Settings saved. Active Private LLM: ${data.privateLlmModel}.`
          : 'Settings saved on server.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    await saveAllSettings();
  }

  const runningModels = ollamaDiscovery?.runningModels || [];
  const installedOnlyModels = (ollamaDiscovery?.installedModels || []).filter(
    (m) => !m.isRunning
  );
  const allDiscovered = ollamaDiscovery?.allModels || [];
  const modelInDiscovered = Boolean(
    privateModel && allDiscovered.some((m) => m.name === privateModel)
  );
  const showManualInput =
    customModelMode || allDiscovered.length === 0 || (Boolean(privateModel) && !modelInDiscovered);
  const hasUnsavedPrivateChange =
    privateModel.trim() !== settings.privateLlmModel ||
    (privateUrl.trim() || 'http://localhost:11434') !==
      (settings.privateLlmBaseUrl || 'http://localhost:11434') ||
    qaProvider !== settings.qaProvider;

  return (
    <div className="mx-auto max-w-[960px] px-6 py-10 space-y-8">
      <div className="space-y-2 border-b border-[#E5DFD3] pb-5">
        <p className="text-xs font-medium tracking-widest uppercase text-[#57534E]">
          Server Endpoints &amp; LLM Engine Configuration
        </p>
        <h1 className="font-serif text-3xl font-semibold text-[#1C1917]">App Settings</h1>
        <p className="text-sm text-[#57534E]">
          Configure external Natal &amp; Transit REST templates, chunk window cap, Gemini artifact
          builder, Anthropic Claude Q&amp;A engine, and Private LLM (Ollama) routing.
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

        {/* 02. Cloud LLM Models */}
        <section className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] p-6 space-y-6">
          <h2 className="font-serif text-lg font-semibold text-[#1C1917]">
            02. Cloud LLM Models (Gemini Pipeline &amp; Anthropic Claude Q&amp;A)
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="border border-[#E5DFD3] rounded-md p-4 space-y-3 bg-[#F3EFE6]/40">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#9A3412]">
                Gemini (Artifact Builder &amp; Q&amp;A)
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
                Builds all unified MD, AD, and 7-Domain PD artifacts and can also run final Q&amp;A
                reasoning via the <span className="font-mono">@google/genai</span> SDK.
              </p>
            </div>

            <div className="border border-[#E5DFD3] rounded-md p-4 space-y-3 bg-[#F3EFE6]/40">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#1E3A8A]">
                Anthropic Claude (Q&amp;A Prediction Engine Only)
              </h3>
              <p className="text-xs text-[#57534E] leading-relaxed">
                Used only for final Q&amp;A reasoning over Gemini-built ledgers (does not create
                separate pipeline caches).
              </p>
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
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-serif text-lg font-semibold text-[#1C1917]">
              03. Downstream Runtime Q&amp;A Engine (Ollama / Private LLM or Public)
            </h2>
            {hasUnsavedPrivateChange && (
              <button
                type="button"
                disabled={saving}
                onClick={saveAllSettings}
                className="inline-flex items-center gap-1.5 rounded border border-[#9A3412]/40 bg-[#9A3412]/10 px-3 py-1.5 text-xs font-medium text-[#9A3412] hover:bg-[#9A3412]/15"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Save Private LLM Selection'}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1 bg-[#EBE5D8] rounded-md">
            {(
              [
                ['private', 'Private LLM / Ollama (Default)'],
                ['gemini', 'Public: Gemini'],
                ['anthropic', 'Public: Anthropic Claude'],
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

          {/* Ollama Discovery Status Banner */}
          <div className="rounded-md border border-[#E5DFD3] bg-[#F3EFE6]/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs">
                <Server className="w-4 h-4 text-[#9A3412]" />
                <span className="font-semibold text-[#1C1917]">
                  Ollama Local &amp; Running Model Discovery
                </span>
              </div>
              <button
                type="button"
                disabled={loadingOllama}
                onClick={() => loadOllamaModels()}
                className="inline-flex items-center gap-1.5 rounded border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-1.5 text-xs font-medium text-[#1C1917] hover:bg-[#EBE5D8] disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingOllama ? 'animate-spin' : ''}`} />
                {loadingOllama ? 'Checking Ollama...' : 'Load Running Ollama Models'}
              </button>
            </div>

            {ollamaDiscovery && ollamaDiscovery.reachable && (
              <div className="text-xs text-[#14532D] space-y-1">
                <p className="font-medium">
                  Connected to Ollama at{' '}
                  <span className="font-mono">{ollamaDiscovery.resolvedOrigin}</span> ·{' '}
                  <strong>{runningModels.length}</strong> currently running (<code>/api/ps</code>) ·{' '}
                  <strong>{ollamaDiscovery.installedModels.length}</strong> installed (
                  <code>/api/tags</code>)
                </p>
                {runningModels.length > 0 && (
                  <p className="text-[#57534E] font-mono text-[11px]">
                    Running now: {runningModels.map((m) => m.name).join(', ')}
                  </p>
                )}
              </div>
            )}

            {ollamaDiscovery && !ollamaDiscovery.reachable && (
              <div className="rounded border border-[#9A3412]/30 bg-[#9A3412]/5 px-3 py-2 text-xs text-[#9A3412] leading-relaxed">
                {ollamaDiscovery.error ||
                  'Ollama is not reachable from the app server at this URL. Start Ollama locally ("ollama serve") and click Load Running Ollama Models.'}
              </div>
            )}
          </div>

          <div className="space-y-4 pt-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                  Ollama / Private LLM Base URL
                </label>
                <input
                  type="url"
                  value={privateUrl}
                  onChange={(e) => setPrivateUrl(e.target.value)}
                  placeholder="http://localhost:11434"
                  className="w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-3.5 py-2 font-mono text-xs text-[#1C1917]"
                />
                <p className="text-[11px] text-[#57534E]">
                  Accepts <span className="font-mono">http://localhost:11434</span> (auto-routes to{' '}
                  <span className="font-mono">/v1/chat/completions</span>) or an explicit OpenAI /
                  Ollama <span className="font-mono">/api/chat</span> endpoint.
                </p>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                  Select Private LLM Model (Ollama)
                </label>

                {allDiscovered.length > 0 && (
                  <select
                    value={showManualInput ? '__custom__' : privateModel}
                    onChange={(e) => {
                      if (e.target.value === '__custom__') {
                        setCustomModelMode(true);
                      } else {
                        setCustomModelMode(false);
                        setPrivateModel(e.target.value);
                      }
                    }}
                    className="w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-3.5 py-2 font-mono text-xs text-[#1C1917]"
                  >
                    {!privateModel && <option value="">-- Select an Ollama model --</option>}
                    {runningModels.length > 0 && (
                      <optgroup label="Currently Running in Ollama (/api/ps)">
                        {runningModels.map((m) => (
                          <option key={`run-${m.name}`} value={m.name}>
                            {m.name} [Running
                            {m.parameterSize ? ` · ${m.parameterSize}` : ''}
                            {m.sizeBytes ? ` · ${formatBytes(m.sizeBytes)}` : ''}]
                          </option>
                        ))}
                      </optgroup>
                    )}
                    {installedOnlyModels.length > 0 && (
                      <optgroup label="Installed in Ollama (/api/tags)">
                        {installedOnlyModels.map((m) => (
                          <option key={`inst-${m.name}`} value={m.name}>
                            {m.name}
                            {m.parameterSize || m.sizeBytes
                              ? ` [${[m.parameterSize, formatBytes(m.sizeBytes)]
                                  .filter(Boolean)
                                  .join(' · ')}]`
                              : ''}
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <option value="__custom__">Enter custom model identifier...</option>
                  </select>
                )}

                {showManualInput && (
                  <input
                    type="text"
                    value={privateModel}
                    onChange={(e) => setPrivateModel(e.target.value)}
                    placeholder="e.g., qwen2.5:14b or llama3.1:8b"
                    className="w-full rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-3.5 py-2 font-mono text-xs text-[#1C1917]"
                  />
                )}

                <p className="text-[11px] text-[#57534E]">
                  {settings.privateLlmModel ? (
                    <>
                      Saved active model:{' '}
                      <span className="font-mono text-[#1C1917]">{settings.privateLlmModel}</span>
                    </>
                  ) : (
                    'Pick a running/installed Ollama model above and click Save Settings.'
                  )}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                  Auth Header Name (Optional for Local Ollama)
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
                      : 'Optional bearer token (blank for local Ollama)'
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
