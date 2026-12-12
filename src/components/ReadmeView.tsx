import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Database,
  Layers,
  Lock,
  MessageSquare,
  Settings,
  Terminal,
} from 'lucide-react';

type ManualSectionId =
  | 'all'
  | 'overview'
  | 'settings'
  | 'onboard'
  | 'md-cache'
  | 'ad-cache'
  | 'pd-cache'
  | 'qa-console'
  | 'troubleshooting';

interface ReadmeViewProps {
  hasActiveProfile: boolean;
  activePersonId: string | null;
  onNavigate: (view: 'onboarding' | 'atlas' | 'pipeline' | 'prompts' | 'qa' | 'settings') => void;
}

const SECTIONS: Array<{ id: ManualSectionId; label: string }> = [
  { id: 'all', label: 'All Chapters' },
  { id: 'overview', label: '01. Architecture' },
  { id: 'settings', label: '02. Settings' },
  { id: 'onboard', label: '03. Layer 1 Onboard' },
  { id: 'md-cache', label: '04. MD Cache' },
  { id: 'ad-cache', label: '05. AD Cache' },
  { id: 'pd-cache', label: '06. PD Cache' },
  { id: 'qa-console', label: '07. Q&A Console' },
  { id: 'troubleshooting', label: '08. Troubleshooting' },
];

export const ReadmeView: React.FC<ReadmeViewProps> = ({
  hasActiveProfile,
  activePersonId,
  onNavigate,
}) => {
  const [activeSection, setActiveSection] = useState<ManualSectionId>('all');

  const show = (id: Exclude<ManualSectionId, 'all'>) =>
    activeSection === 'all' || activeSection === id;

  return (
    <div className="mx-auto max-w-[1100px] px-6 py-10 space-y-8">
      {/* Header */}
      <div className="border-b border-[#E5DFD3] pb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="space-y-2 max-w-3xl">
          <div className="flex items-center gap-2 text-xs font-medium tracking-widest uppercase text-[#9A3412]">
            <BookOpen className="w-3.5 h-3.5" />
            <span>Lifeline Documentation · Step-by-Step Manual</span>
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-[#1C1917]">
            Operations README: Cache Pipeline &amp; Q&amp;A Guide
          </h1>
          <p className="text-sm leading-relaxed text-[#57534E]">
            Complete walkthrough covering endpoint and Ollama setup in Settings, Layer 1 Natal
            onboarding, configuring and running <strong className="text-[#1C1917]">MD Cache</strong>,{' '}
            <strong className="text-[#1C1917]">AD Cache</strong>, and{' '}
            <strong className="text-[#1C1917]">PD Event Ledgers</strong> (direct execution or
            consolidated prompt fallback), and querying ledgers in Downstream Q&amp;A.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#D6CEBE] bg-[#FBF9F5] px-3 py-2 text-xs font-medium text-[#1C1917] hover:bg-[#EBE5D8] transition-colors whitespace-nowrap"
          >
            <Settings className="w-3.5 h-3.5 text-[#9A3412]" />
            Open Settings
          </button>
          <button
            type="button"
            onClick={() => onNavigate(hasActiveProfile ? 'pipeline' : 'onboarding')}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#9A3412] px-3.5 py-2 text-xs font-medium text-[#FBF9F5] hover:bg-[#7C2D12] transition-colors whitespace-nowrap"
          >
            <span>
              {hasActiveProfile
                ? `Go to Pipeline (${activePersonId})`
                : 'Go to Login / Onboard'}
            </span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive Chapter Filter Bar */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#EBE5D8] rounded-md">
        {SECTIONS.map((sec) => (
          <button
            key={sec.id}
            type="button"
            onClick={() => setActiveSection(sec.id)}
            className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              activeSection === sec.id
                ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            {sec.label}
          </button>
        ))}
      </div>

      {/* Chapter 01: Architecture & Cache Matrix */}
      {show('overview') && (
        <section className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] p-6 sm:p-7 space-y-6">
          <div className="space-y-1.5 border-b border-[#E5DFD3] pb-4">
            <div className="flex items-center gap-2 text-xs font-mono text-[#9A3412]">
              <Layers className="w-3.5 h-3.5" />
              <span>Chapter 01</span>
            </div>
            <h2 className="font-serif text-2xl font-semibold text-[#1C1917]">
              How the 4-Layer Pipeline &amp; Unified Gemini Store Work
            </h2>
            <p className="text-xs text-[#57534E] leading-relaxed max-w-3xl">
              Lifeline computes each astrological layer once, verifies the JSON, and locks it on disk
              under <span className="font-mono text-[#1C1917]">data/profiles/&lt;personId&gt;/</span>.
              All pipeline caches (MD, AD, and the 7 PD Event Ledgers) are generated and stored
              once under the unified <strong className="text-[#1C1917]">Gemini</strong> store so you
              never pay twice to rebuild caches when switching Q&amp;A reasoning engines.
            </p>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E5DFD3] text-[11px] uppercase tracking-wider text-[#57534E]">
                  <th className="py-2.5 pr-4 font-semibold">Layer</th>
                  <th className="py-2.5 pr-4 font-semibold">Artifact Created</th>
                  <th className="py-2.5 pr-4 font-semibold">Transit &amp; Moon Policy</th>
                  <th className="py-2.5 pr-4 font-semibold">Prerequisite</th>
                  <th className="py-2.5 font-semibold">Disk Location</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DFD3] text-[#1C1917]">
                <tr>
                  <td className="py-3 pr-4 font-mono font-semibold text-[#9A3412]">Layer 1</td>
                  <td className="py-3 pr-4">Natal Dictionary (6 JSON files)</td>
                  <td className="py-3 pr-4">No transits (D1, 16 Vargas, Balas, Dasha tree)</td>
                  <td className="py-3 pr-4">NATAL_V1 dump / REST / Sample</td>
                  <td className="py-3 font-mono text-[11px] text-[#57534E]">
                    data/profiles/&lt;id&gt;/*.json
                  </td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-mono font-semibold text-[#9A3412]">Layer 2</td>
                  <td className="py-3 pr-4">MD Cache (One-Time per MD)</td>
                  <td className="py-3 pr-4">Zero transits · Age Bracket + 27 scenarios</td>
                  <td className="py-3 pr-4">Layer 1 onboarded</td>
                  <td className="py-3 font-mono text-[11px] text-[#57534E]">
                    caches/gemini/md_&lt;md&gt;.json
                  </td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-mono font-semibold text-[#1E3A8A]">Layer 3</td>
                  <td className="py-3 pr-4">AD Cache (One-Time per MD &gt; AD)</td>
                  <td className="py-3 pr-4">Gochara transits with Moon stripped</td>
                  <td className="py-3 pr-4">Parent MD Cache locked</td>
                  <td className="py-3 font-mono text-[11px] text-[#57534E]">
                    caches/gemini/ad_&lt;md&gt;_&lt;ad&gt;.json
                  </td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-mono font-semibold text-[#14532D]">Layer 4/5</td>
                  <td className="py-3 pr-4">7 Domain PD Event Ledgers</td>
                  <td className="py-3 pr-4">Full Moon + Gochara transits per PD slice</td>
                  <td className="py-3 pr-4">MD Cache + AD Cache locked</td>
                  <td className="py-3 font-mono text-[11px] text-[#57534E]">
                    caches/gemini/ledgers/&lt;md_ad&gt;/&lt;domain&gt;.json
                  </td>
                </tr>
                <tr>
                  <td className="py-3 pr-4 font-mono font-semibold text-[#1C1917]">Runtime</td>
                  <td className="py-3 pr-4">Downstream Q&amp;A Predictions</td>
                  <td className="py-3 pr-4">Auto-routes month &amp; domain across ledgers</td>
                  <td className="py-3 pr-4">At least 1 Domain Ledger</td>
                  <td className="py-3 font-mono text-[11px] text-[#57534E]">
                    Private LLM / Gemini / Claude
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1 text-xs">
            <div className="border border-[#E5DFD3] rounded-md p-4 bg-[#F3EFE6]/45 space-y-1.5">
              <div className="font-semibold text-[#1C1917]">One-Time Cache Lock</div>
              <p className="text-[#57534E] leading-relaxed">
                Once an MD Cache, AD Cache, or PD inside a domain JSON is created, it is locked on
                disk (`Locked ✓`) so repeated clicks never overwrite verified calculations.
              </p>
            </div>
            <div className="border border-[#E5DFD3] rounded-md p-4 bg-[#F3EFE6]/45 space-y-1.5">
              <div className="font-semibold text-[#1C1917]">Direct API vs. Fallback Prompt</div>
              <p className="text-[#57534E] leading-relaxed">
                Every stage (MD, AD, and every PD/domain) gives you both a one-click server run via
                Gemini and a copyable Consolidated Prompt for ChatGPT, Claude Web, or Gemini Web.
              </p>
            </div>
            <div className="border border-[#E5DFD3] rounded-md p-4 bg-[#F3EFE6]/45 space-y-1.5">
              <div className="font-semibold text-[#1C1917]">Strict Zero-PII Boundary</div>
              <p className="text-[#57534E] leading-relaxed">
                Only anonymous <span className="font-mono">person_id</span> codes and astronomical
                placements are stored and sent in prompts. Personal names and contacts are excluded.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Chapter 02: Settings Configuration */}
      {show('settings') && (
        <section className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] p-6 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[#E5DFD3] pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-mono text-[#9A3412]">
                <Settings className="w-3.5 h-3.5" />
                <span>Chapter 02</span>
              </div>
              <h2 className="font-serif text-2xl font-semibold text-[#1C1917]">
                Configuring Settings Before You Begin
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="text-xs font-medium text-[#9A3412] hover:underline"
            >
              Open Settings Tab
            </button>
          </div>

          <ol className="space-y-4 text-xs text-[#1C1917] leading-relaxed">
            <li className="border border-[#E5DFD3] rounded-md p-4 space-y-2">
              <div className="font-semibold text-sm">
                Step 1 — Configure External REST Endpoints (Natal &amp; Transits)
              </div>
              <p className="text-[#57534E]">
                In <strong className="text-[#1C1917]">01. External REST Endpoints</strong>, verify
                the URL templates for your ephemeris service:
              </p>
              <ul className="list-disc pl-5 space-y-1 text-[#57534E]">
                <li>
                  <strong className="text-[#1C1917]">Natal Template:</strong> Must include{' '}
                  <span className="font-mono text-[#1C1917]">{'{personId}'}</span> (for example{' '}
                  <span className="font-mono">http://localhost:8080/api/natal/v1/dump/{'{personId}'}</span>).
                </li>
                <li>
                  <strong className="text-[#1C1917]">Transit Template:</strong> Must include{' '}
                  <span className="font-mono text-[#1C1917]">{'{personId}'}</span>,{' '}
                  <span className="font-mono text-[#1C1917]">{'{from}'}</span>, and{' '}
                  <span className="font-mono text-[#1C1917]">{'{to}'}</span>.
                </li>
                <li>
                  <strong className="text-[#1C1917]">Max Chunk (Months):</strong> Set up to{' '}
                  <span className="font-mono">12</span> months per HTTP call. Multi-year ADs are
                  automatically split into chunks and merged chronologically in the background.
                </li>
                <li>
                  If you do not have an external REST server running, you can still use{' '}
                  <strong className="text-[#1C1917]">Sample NV1-XMHEB8</strong> or{' '}
                  <strong className="text-[#1C1917]">Paste NATAL_V1</strong> for onboarding and
                  paste raw Gochara transits directly in Step 2.
                </li>
              </ul>
            </li>

            <li className="border border-[#E5DFD3] rounded-md p-4 space-y-2">
              <div className="font-semibold text-sm">
                Step 2 — Pick Cloud LLM Models (Gemini Pipeline &amp; Optional Claude Q&amp;A)
              </div>
              <ul className="list-disc pl-5 space-y-1 text-[#57534E]">
                <li>
                  <strong className="text-[#1C1917]">Gemini Model Alias:</strong> Pick{' '}
                  <span className="font-mono text-[#1C1917]">gemini-4-hydrogen</span> (fast default)
                  or <span className="font-mono text-[#1C1917]">gemini-4-neon</span> (deep reasoning)
                  used for direct MD, AD, and PD generation. Ensure{' '}
                  <span className="font-mono">GEMINI_API_KEY</span> is configured on the server (or
                  use the Manual Fallback prompts without needing a live API key).
                </li>
                <li>
                  <strong className="text-[#1C1917]">Anthropic Claude (Q&amp;A Only):</strong>{' '}
                  Optionally configure <span className="font-mono">Anthropic Model</span> (e.g.,{' '}
                  <span className="font-mono">claude-sonnet-4-5</span>) and your API key to use
                  Claude as an additional Q&amp;A prediction engine.
                </li>
              </ul>
            </li>

            <li className="border border-[#E5DFD3] rounded-md p-4 space-y-2">
              <div className="font-semibold text-sm">
                Step 3 — Connect Private LLM / Ollama for Local Q&amp;A
              </div>
              <ol className="list-decimal pl-5 space-y-1 text-[#57534E]">
                <li>
                  Start Ollama on your machine (<span className="font-mono">ollama serve</span>) and
                  ensure at least one model is installed or running (e.g.,{' '}
                  <span className="font-mono">ollama run qwen2.5:14b</span>).
                </li>
                <li>
                  In <strong className="text-[#1C1917]">03. Downstream Runtime Q&amp;A Engine</strong>,
                  set <strong className="text-[#1C1917]">Ollama / Private LLM Base URL</strong>{' '}
                  (default <span className="font-mono text-[#1C1917]">http://localhost:11434</span>).
                </li>
                <li>
                  Click <strong className="text-[#1C1917]">Load Running Ollama Models</strong>.
                  Lifeline queries both <span className="font-mono">/api/ps</span> (currently
                  loaded in memory) and <span className="font-mono">/api/tags</span> (installed).
                </li>
                <li>
                  Choose your desired model in <strong className="text-[#1C1917]">Select Private LLM Model</strong>,
                  keep or switch your default Q&amp;A engine, and click{' '}
                  <strong className="text-[#1C1917]">Save Settings</strong>.
                </li>
              </ol>
            </li>
          </ol>
        </section>
      )}

      {/* Chapter 03: Layer 1 Onboarding */}
      {show('onboard') && (
        <section className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] p-6 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[#E5DFD3] pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-mono text-[#9A3412]">
                <Database className="w-3.5 h-3.5" />
                <span>Chapter 03</span>
              </div>
              <h2 className="font-serif text-2xl font-semibold text-[#1C1917]">
                Layer 1: Sign In &amp; Onboard a Natal Profile
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('onboarding')}
              className="text-xs font-medium text-[#9A3412] hover:underline"
            >
              Open Login / Onboard
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs leading-relaxed">
            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                How to Onboard a Chart
              </h3>
              <ol className="list-decimal pl-5 space-y-2 text-[#1C1917]">
                <li>
                  Go to <strong className="text-[#9A3412]">Login / Onboard</strong> and enter a
                  unique <span className="font-mono font-semibold">Person ID</span> (alphanumeric,
                  hyphens, underscores — e.g., <span className="font-mono">NV1-XMHEB8</span>).
                </li>
                <li>
                  Select your Natal Footprint Source:
                  <ul className="list-disc pl-5 mt-1 space-y-1 text-[#57534E]">
                    <li>
                      <strong className="text-[#1C1917]">Sample NV1-XMHEB8:</strong> Built-in test
                      chart for immediate walkthroughs.
                    </li>
                    <li>
                      <strong className="text-[#1C1917]">REST Endpoint:</strong> Pulls{' '}
                      <span className="font-mono">NATAL_V1</span> directly from your configured
                      Settings URL.
                    </li>
                    <li>
                      <strong className="text-[#1C1917]">Paste NATAL_V1:</strong> Paste a plain-text
                      horoscope dump directly into the box.
                    </li>
                  </ul>
                </li>
                <li>
                  Click <strong className="text-[#1C1917]">Onboard &amp; Sign In (Gemini)</strong>.
                  Saved profiles appear under <strong className="text-[#1C1917]">Saved Dictionary Folders</strong>{' '}
                  on the right so you can switch back anytime in one click.
                </li>
              </ol>
            </div>

            <div className="border border-[#E5DFD3] rounded-md p-4 bg-[#F3EFE6]/45 space-y-2.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#57534E]">
                Verify in Natal Atlas Before Running Caches
              </h3>
              <p className="text-[#57534E]">
                Onboarding automatically opens <strong className="text-[#1C1917]">Natal Atlas</strong>{' '}
                and writes 6 structured files: <span className="font-mono">natal_core.json</span>,{' '}
                <span className="font-mono">house_strength_and_stars.json</span>,{' '}
                <span className="font-mono">ashtakavarga_and_balas.json</span>,{' '}
                <span className="font-mono">dasha_master_tree.json</span>,{' '}
                <span className="font-mono">vargas_catalog.json</span>, and{' '}
                <span className="font-mono">manifest.json</span>.
              </p>
              <p className="text-[#57534E]">
                Check the <strong className="text-[#1C1917]">Dasha Tree</strong> dates and{' '}
                <strong className="text-[#1C1917]">7-Domain Natal Baseline</strong> in Natal Atlas,
                then switch to <strong className="text-[#9A3412]">Pipeline &amp; Ledgers</strong> to
                build MD, AD, and PD caches.
              </p>
            </div>
          </div>
        </section>
      )}

      {/* Chapter 04: MD Cache */}
      {show('md-cache') && (
        <section className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] p-6 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[#E5DFD3] pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-mono text-[#9A3412]">
                <Lock className="w-3.5 h-3.5" />
                <span>Chapter 04 · Step 1 in Pipeline &amp; Ledgers</span>
              </div>
              <h2 className="font-serif text-2xl font-semibold text-[#1C1917]">
                How to Configure &amp; Run MD Cache (Layer 2)
              </h2>
            </div>
            {hasActiveProfile && (
              <button
                type="button"
                onClick={() => onNavigate('pipeline')}
                className="text-xs font-medium text-[#9A3412] hover:underline"
              >
                Open Pipeline &amp; Ledgers
              </button>
            )}
          </div>

          <p className="text-xs text-[#57534E] leading-relaxed">
            The <strong className="text-[#1C1917]">MD Cache</strong> evaluates pure natal chart
            promise across all 7 life domains and 27 scenarios for an entire Mahadasha period. Moon
            and Gochara transits are <strong className="text-[#1C1917]">always excluded</strong> at
            this layer. It is created once per Mahadasha lord and locked.
          </p>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
            <div className="border border-[#E5DFD3] rounded-md p-4 space-y-3">
              <h3 className="font-semibold uppercase tracking-wider text-[#9A3412]">
                Configuration Fields (Step 1 Card)
              </h3>
              <dl className="space-y-2.5 text-[#57534E]">
                <div>
                  <dt className="font-semibold text-[#1C1917]">1. Mahadasha (MD) to Create</dt>
                  <dd>
                    Select the Mahadasha lord (e.g., <span className="font-mono">Venus</span>) with
                    its full date span. Already-built MDs display <span className="font-mono">— Created ✓</span>.
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-[#1C1917]">2. MD Age From / MD Age To</dt>
                  <dd>
                    Set the native&apos;s age range spanning this Mahadasha (default{' '}
                    <span className="font-mono">42</span> to <span className="font-mono">62</span>).
                    This tells the model which life-stage scenarios are primary vs. background.
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-[#1C1917]">3. Optional MD Prompt Focus</dt>
                  <dd>
                    Optionally add special context (e.g., career status, business vs. salaried
                    focus) to weight macro corridor scoring.
                  </dd>
                </div>
              </dl>
            </div>

            <div className="border border-[#E5DFD3] rounded-md p-4 space-y-3">
              <h3 className="font-semibold uppercase tracking-wider text-[#1E3A8A]">
                Two Ways to Run &amp; Save MD Cache
              </h3>
              <div className="space-y-3 text-[#57534E]">
                <div>
                  <div className="font-semibold text-[#1C1917]">Option A — Direct Gemini Execution</div>
                  <p>
                    Click <strong className="text-[#1C1917]">Create MD Cache (&lt;MD&gt; · Gemini)</strong>.
                    Lifeline builds the full prompt from Layer 1 files, calls Gemini, validates the
                    JSON, saves <span className="font-mono">caches/gemini/md_&lt;md&gt;.json</span>,
                    and locks the Step 1 button.
                  </p>
                </div>
                <div>
                  <div className="font-semibold text-[#1C1917]">
                    Option B — Consolidated Prompt / Fallback (External LLM)
                  </div>
                  <p>
                    Click <strong className="text-[#1E3A8A]">Consolidated Prompt / Fallback</strong>,
                    copy the full prompt, run it in ChatGPT / Claude Web / Gemini Web, paste the
                    JSON output (or upload <span className="font-mono">.json/.txt</span>), enter a
                    Source label, and click{' '}
                    <strong className="text-[#1C1917]">Create MD Cache from Fallback Output</strong>.
                  </p>
                </div>
                <p className="text-[#14532D] font-medium">
                  Inspect result anytime under ledger tab{' '}
                  <span className="font-mono">1. MD Cache Ledger</span> (Formatted or Raw JSON).
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Chapter 05: AD Cache */}
      {show('ad-cache') && (
        <section className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] p-6 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[#E5DFD3] pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-mono text-[#1E3A8A]">
                <Lock className="w-3.5 h-3.5" />
                <span>Chapter 05 · Step 2 in Pipeline &amp; Ledgers</span>
              </div>
              <h2 className="font-serif text-2xl font-semibold text-[#1C1917]">
                How to Configure &amp; Run AD Cache (Layer 3)
              </h2>
            </div>
            <span className="font-mono text-xs text-[#9A3412]">
              Prerequisite: Parent MD Cache Locked ✓
            </span>
          </div>

          <p className="text-xs text-[#57534E] leading-relaxed">
            The <strong className="text-[#1C1917]">AD Cache</strong> specializes the parent MD
            corridors into the specific Antardasha chamber and overlays slow/medium Gochara transits
            across the AD window. <strong className="text-[#1C1917]">Moon transits are stripped</strong>{' '}
            automatically at Layer 3 to preserve macro clarity and cut token size by ~70–85%.
          </p>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
            <div className="border border-[#E5DFD3] rounded-md p-4 space-y-3">
              <h3 className="font-semibold uppercase tracking-wider text-[#9A3412]">
                Configuration Fields &amp; Background Transits
              </h3>
              <dl className="space-y-2.5 text-[#57534E]">
                <div>
                  <dt className="font-semibold text-[#1C1917]">1. Antardasha (AD) to Fire</dt>
                  <dd>
                    Select the target AD under your active MD (e.g.,{' '}
                    <span className="font-mono">Venus &gt; Saturn</span>). Selecting an AD
                    automatically triggers a silent background transit ensure using your Settings
                    endpoint (or workspace sample if onboarded in sample mode).
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-[#1C1917]">2. Emergency Raw Transit Paste</dt>
                  <dd>
                    If the Transit REST host is unreachable, Step 2 shows{' '}
                    <strong className="text-[#1E3A8A]">
                      Or paste raw Gochara transit dump if REST host is offline
                    </strong>
                    . Paste your Gochara text and click{' '}
                    <strong className="text-[#1C1917]">Save Transit Dump</strong>.
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-[#1C1917]">3. AD Age From / To &amp; Prompt Instruction</dt>
                  <dd>
                    Enter the tighter age bracket for this AD (e.g.,{' '}
                    <span className="font-mono">48</span> to <span className="font-mono">52</span>)
                    and specific focus notes (e.g., job restart vs. business). Click{' '}
                    <strong className="text-[#1E3A8A]">Preview AD Prompt</strong> to verify the
                    prompt and Moon-stripped transit token count before running.
                  </dd>
                </div>
              </dl>
            </div>

            <div className="border border-[#E5DFD3] rounded-md p-4 space-y-3">
              <h3 className="font-semibold uppercase tracking-wider text-[#1E3A8A]">
                Two Ways to Run &amp; Save AD Cache
              </h3>
              <div className="space-y-3 text-[#57534E]">
                <div>
                  <div className="font-semibold text-[#1C1917]">Option A — Direct Gemini Execution</div>
                  <p>
                    Wait until background transits show <span className="text-[#14532D] font-semibold">Ready</span>{' '}
                    (or let firing auto-fetch them), then click{' '}
                    <strong className="text-[#1C1917]">Fire AD Cache (&lt;MD&gt; &gt; &lt;AD&gt;)</strong>.
                    It saves <span className="font-mono">caches/gemini/ad_&lt;md&gt;_&lt;ad&gt;.json</span>{' '}
                    and locks the AD Cache.
                  </p>
                </div>
                <div>
                  <div className="font-semibold text-[#1C1917]">
                    Option B — Consolidated Prompt / Fallback (External LLM)
                  </div>
                  <p>
                    Click <strong className="text-[#1E3A8A]">Consolidated Prompt / Fallback</strong> in
                    Step 2. The generated prompt automatically embeds the Layer 1 natal digest, parent
                    MD Cache, and Moon-stripped AD transits. Run it externally, paste the JSON
                    response, and click{' '}
                    <strong className="text-[#1C1917]">Create AD Cache from Fallback Output</strong>.
                  </p>
                </div>
                <p className="text-[#14532D] font-medium">
                  Inspect result anytime under ledger tab{' '}
                  <span className="font-mono">2. AD Cache Ledger</span>.
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Chapter 06: PD Cache / 7 Domain Ledgers */}
      {show('pd-cache') && (
        <section className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] p-6 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[#E5DFD3] pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-mono text-[#14532D]">
                <Terminal className="w-3.5 h-3.5" />
                <span>Chapter 06 · Step 3 in Pipeline &amp; Ledgers</span>
              </div>
              <h2 className="font-serif text-2xl font-semibold text-[#1C1917]">
                How to Configure &amp; Run PD Cache / 7-Domain Event Ledgers (Layer 4/5)
              </h2>
            </div>
            <span className="font-mono text-xs text-[#9A3412]">
              Prerequisites: MD Cache ✓ + AD Cache ✓ + Transits
            </span>
          </div>

          <p className="text-xs text-[#57534E] leading-relaxed">
            Step 3 builds the 7 standalone domain ledger files (<span className="font-mono">career.json</span>,{' '}
            <span className="font-mono">finance.json</span>, <span className="font-mono">relationships.json</span>,{' '}
            <span className="font-mono">family.json</span>, <span className="font-mono">property_legal.json</span>,{' '}
            <span className="font-mono">education_growth.json</span>, <span className="font-mono">health.json</span>)
            stored in <span className="font-mono">caches/gemini/ledgers/&lt;md_ad&gt;/</span>. Unlike
            Layer 2 and Layer 3, <strong className="text-[#1C1917]">Moon transits are always included</strong>{' '}
            here (Tara Bala, Chandra Bala, and exact lunar hits). Each PD is appended cleanly into the
            target domain JSON and locked individually once created.
          </p>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
            <div className="border border-[#E5DFD3] rounded-md p-4 space-y-3">
              <h3 className="font-semibold uppercase tracking-wider text-[#9A3412]">
                Direct Generation (PD-by-PD)
              </h3>
              <ol className="list-decimal pl-5 space-y-2 text-[#57534E]">
                <li>
                  <strong className="text-[#1C1917]">Select a PD:</strong> Use the{' '}
                  <strong className="text-[#1C1917]">Pratyantardasha (PD) to Run (PD by PD)</strong>{' '}
                  dropdown or click any node in the{' '}
                  <strong className="text-[#1C1917]">PD-by-PD Sequence</strong> strip (e.g.,{' '}
                  <span className="font-mono">#55 Saturn (0/7)</span>).
                </li>
                <li>
                  <strong className="text-[#1C1917]">Run All 7 Domains for This PD:</strong> Click{' '}
                  <strong className="text-[#9A3412]">Generate All 7 Ledgers for PD #X</strong> (or{' '}
                  <em>Append Remaining</em> if some domains already completed). Lifeline updates each
                  of the 7 domain files in turn, preserving progress if one domain hits a rate limit.
                </li>
                <li>
                  <strong className="text-[#1C1917]">Or Run One Domain at a Time:</strong> On any
                  individual domain card, click <strong className="text-[#1C1917]">Generate PD #X</strong>{' '}
                  (or <strong className="text-[#1C1917]">Append PD #X</strong> if the ledger file
                  already contains earlier PDs).
                </li>
              </ol>
            </div>

            <div className="border border-[#E5DFD3] rounded-md p-4 space-y-3">
              <h3 className="font-semibold uppercase tracking-wider text-[#1E3A8A]">
                Consolidated Prompt / Fallback per PD &amp; per Domain
              </h3>
              <ol className="list-decimal pl-5 space-y-2 text-[#57534E]">
                <li>
                  Click <strong className="text-[#1E3A8A]">Fallback</strong> on any specific domain
                  card (e.g., <span className="font-mono">career.json</span>) or{' '}
                  <strong className="text-[#1E3A8A]">Consolidated Prompt / Fallback</strong> in the
                  Step 3 header.
                </li>
                <li>
                  Choose <strong className="text-[#1C1917]">Domain Event Ledger</strong> and set{' '}
                  <strong className="text-[#1C1917]">Consolidated Scope</strong>:
                  <ul className="list-disc pl-5 mt-1 space-y-1">
                    <li>
                      <strong className="text-[#1C1917]">Single PD Slice (PD by PD):</strong> Generates
                      the exact prompt for your chosen PD + full Moon transit slice for that domain.
                      Recommended to prevent external LLM output truncation.
                    </li>
                    <li>
                      <strong className="text-[#1C1917]">All Overlapping PDs for This Domain:</strong>{' '}
                      Combines all remaining unlocked PDs for that domain into one consolidated prompt.
                    </li>
                  </ul>
                </li>
                <li>
                  Copy the prompt, run it in your external LLM, paste the JSON result, and click{' '}
                  <strong className="text-[#1C1917]">Create PD Cache from Fallback Output</strong>. Use
                  the 7-domain progress stepper in the modal to step across all 7 files quickly.
                </li>
              </ol>
            </div>
          </div>

          <div className="border border-[#E5DFD3] rounded-md p-4 bg-[#F3EFE6]/45 text-xs text-[#57534E] leading-relaxed">
            <strong className="text-[#1C1917]">Reviewing Generated Triggers:</strong> Click{' '}
            <strong className="text-[#1E3A8A]">Open Ledger</strong> on any card (or select{' '}
            <span className="font-mono">3. PD Event Ledger</span> below Step 3) to filter event
            triggers by PD index, polarity (<span className="font-mono">Breakthrough</span>,{' '}
            <span className="font-mono">Supportive</span>, <span className="font-mono">Mixed</span>,{' '}
            <span className="font-mono">Caution</span>, <span className="font-mono">Friction</span>),
            or search keywords/PAR/gates.
          </div>
        </section>
      )}

      {/* Chapter 07: Downstream Q&A Console */}
      {show('qa-console') && (
        <section className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] p-6 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[#E5DFD3] pb-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-mono text-[#9A3412]">
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Chapter 07</span>
              </div>
              <h2 className="font-serif text-2xl font-semibold text-[#1C1917]">
                Querying Event Ledgers in Downstream Q&amp;A
              </h2>
            </div>
            {hasActiveProfile && (
              <button
                type="button"
                onClick={() => onNavigate('qa')}
                className="text-xs font-medium text-[#9A3412] hover:underline"
              >
                Open Q&amp;A Console
              </button>
            )}
          </div>

          <ol className="list-decimal pl-5 space-y-2.5 text-xs text-[#57534E] leading-relaxed">
            <li>
              <strong className="text-[#1C1917]">Ask by Question &amp; Timeframe Only:</strong> Enter
              a plain-language question mentioning a month or year (e.g.,{' '}
              <em>&quot;I resigned in June 2026. When will I get a new job back?&quot;</em>). The
              month/year is detected straight from your question, and you do not need to manually
              select MD, AD, or PD unless you expand the optional override.
            </li>
            <li>
              <strong className="text-[#1C1917]">
                Auto-Route, Single Domain, or Hybrid Multi-Domain Ledgers:
              </strong>{' '}
              Choose <strong className="text-[#1C1917]">Auto-Route</strong> to pick domain files
              automatically, <strong className="text-[#1C1917]">Single Domain</strong> for one
              focused ledger (such as <span className="font-mono">career.json</span>), or{' '}
              <strong className="text-[#1C1917]">Hybrid (Combine)</strong> to merge and correlate
              multiple domains together (for example, <em>Career + Finance</em>,{' '}
              <em>Finance + Health</em>, or <em>Relationships + Career + Finance</em>) in
              chronological order.
            </li>
            <li>
              <strong className="text-[#1C1917]">Select Any of the 3 Reasoning Engines:</strong>{' '}
              Choose <strong className="text-[#1C1917]">Private LLM</strong> (Ollama local model,
              runs with zero timeout limit and shows a live <span className="font-mono">MM:SS</span>{' '}
              timer plus total time taken), <strong className="text-[#1C1917]">Gemini</strong>, or{' '}
              <strong className="text-[#1C1917]">Anthropic Claude</strong>.
            </li>
            <li>
              <strong className="text-[#1C1917]">Live Full Prompt &amp; Auto-Router:</strong> As
              you type your question or switch reasoning engines, the{' '}
              <strong className="text-[#1C1917]">Constructed Q&amp;A Prompt &amp; Auto-Router</strong>{' '}
              panel updates automatically with the full system instruction, routed ledger JSON, and
              month-coverage summary for both local and public LLMs.
            </li>
            <li>
              <strong className="text-[#1C1917]">Verdict Summary, Options &amp; Events:</strong>{' '}
              Click <strong className="text-[#9A3412]">Resolve Timeline</strong> to inspect the
              Verdict Summary, likelihood-ranked options (summary on the left, timeline on the
              right), and numbered breakthrough/event windows below.
            </li>
          </ol>
        </section>
      )}

      {/* Chapter 08: Troubleshooting & Verification Checklist */}
      {show('troubleshooting') && (
        <section className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] p-6 sm:p-7 space-y-5">
          <div className="space-y-1 border-b border-[#E5DFD3] pb-4">
            <div className="flex items-center gap-2 text-xs font-mono text-[#9A3412]">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Chapter 08</span>
            </div>
            <h2 className="font-serif text-2xl font-semibold text-[#1C1917]">
              Quick Troubleshooting Checklist
            </h2>
          </div>

          <div className="divide-y divide-[#E5DFD3] border border-[#E5DFD3] rounded-md text-xs">
            <div className="p-4 space-y-1">
              <div className="font-semibold text-[#1C1917]">
                &quot;Create MD Cache First&quot; or Step 3 buttons disabled
              </div>
              <p className="text-[#57534E]">
                Layers are strictly ordered. Make sure Step 1 (<strong className="text-[#1C1917]">MD Cache</strong>)
                for the active MD is created &amp; locked first, then Step 2 (<strong className="text-[#1C1917]">AD Cache</strong>)
                for the active <span className="font-mono">MD &gt; AD</span>, before Step 3 unlocks.
              </p>
            </div>

            <div className="p-4 space-y-1">
              <div className="font-semibold text-[#1C1917]">
                Ollama models are not showing in Settings or Q&amp;A says no Private LLM selected
              </div>
              <p className="text-[#57534E]">
                Confirm Ollama is running (<span className="font-mono">ollama serve</span>) at your
                configured Base URL (<span className="font-mono">http://localhost:11434</span>),
                click <strong className="text-[#1C1917]">Load Running Ollama Models</strong> in
                Settings, pick a model from the dropdown, and click{' '}
                <strong className="text-[#1C1917]">Save Settings</strong>.
              </p>
            </div>

            <div className="p-4 space-y-1">
              <div className="font-semibold text-[#1C1917]">
                Transit REST endpoint fails or points to self-port
              </div>
              <p className="text-[#57534E]">
                Point Settings to your external ephemeris REST port rather than Lifeline&apos;s own
                port, or paste raw Gochara transit blocks inline inside Step 2 when the error banner
                appears.
              </p>
            </div>

            <div className="p-4 space-y-1">
              <div className="font-semibold text-[#1C1917]">
                External LLM truncates JSON during &quot;All Overlapping PDs&quot; fallback
              </div>
              <p className="text-[#57534E]">
                Switch Consolidated Scope inside the Fallback dialog from{' '}
                <em>All Overlapping PDs</em> to{' '}
                <strong className="text-[#1C1917]">Single PD Slice (PD by PD)</strong> and import
                one PD at a time per domain. Each PD appends cleanly into the same{' '}
                <span className="font-mono">&lt;domain&gt;.json</span> file.
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
