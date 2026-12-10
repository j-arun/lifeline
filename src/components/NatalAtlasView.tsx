import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Eye, FileCode, Layers } from 'lucide-react';
import type {
  AshtakavargaAndBalasArtifact,
  DashaMasterTreeArtifact,
  HouseStrengthAndStarsArtifact,
  ManifestArtifact,
  NatalCoreArtifact,
  ProfileSummary,
  VargasCatalogArtifact,
} from '../shared/lifeline';

export interface LoadedProfileBundle {
  profile: ProfileSummary;
  manifest: ManifestArtifact;
  natalCore: NatalCoreArtifact;
  houseStrengthAndStars: HouseStrengthAndStarsArtifact;
  ashtakavargaAndBalas: AshtakavargaAndBalasArtifact;
  dashaMasterTree: DashaMasterTreeArtifact;
  vargasCatalog: VargasCatalogArtifact;
  folderPath: string;
}

interface NatalAtlasViewProps {
  bundle: LoadedProfileBundle;
  onInspectPrompts: (mdLord: string, adLord: string, pdLord: string) => void;
}

type AtlasTab = 'core' | 'vargas' | 'strengths' | 'dasha' | 'files';

export const NatalAtlasView: React.FC<NatalAtlasViewProps> = ({ bundle, onInspectPrompts }) => {
  const [tab, setTab] = useState<AtlasTab>('core');
  const [vargaFilter, setVargaFilter] = useState<'all' | 'rest' | 'computed'>('all');
  const [selectedVargaCode, setSelectedVargaCode] = useState<string>('D1');
  const [expandedMd, setExpandedMd] = useState<string>('Venus');
  const [expandedAd, setExpandedAd] = useState<string>('4.7');
  const [inspectedFile, setInspectedFile] = useState<string | null>(null);
  const [inspectedContent, setInspectedContent] = useState<string>('');
  const [loadingFile, setLoadingFile] = useState(false);

  const { natalCore, houseStrengthAndStars, ashtakavargaAndBalas, dashaMasterTree, vargasCatalog, manifest } =
    bundle;

  const filteredVargas = useMemo(() => {
    return vargasCatalog.charts.filter((c) => {
      if (vargaFilter === 'rest') return c.source === 'REST_NATAL_V1';
      if (vargaFilter === 'computed') return c.source === 'COMPUTED_D1_ZODIACAL';
      return true;
    });
  }, [vargasCatalog, vargaFilter]);

  const activeVarga =
    vargasCatalog.charts.find((c) => c.code === selectedVargaCode) || vargasCatalog.charts[0];

  async function handleInspectFile(fileName: string) {
    setInspectedFile(fileName);
    setLoadingFile(true);
    try {
      const res = await fetch(
        `/api/profiles/${encodeURIComponent(bundle.profile.personId)}/artifact?file=${encodeURIComponent(
          fileName
        )}`
      );
      const txt = await res.text();
      setInspectedContent(txt);
    } catch {
      setInspectedContent('Failed to load file contents.');
    } finally {
      setLoadingFile(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1280px] px-6 py-8 space-y-8">
      {/* Profile Identity Strip (Zero PII) */}
      <div className="border-b border-[#E5DFD3] pb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534E]">
            <span className="font-mono font-semibold text-[#9A3412]">{bundle.profile.personId}</span>
            <span aria-hidden="true">·</span>
            <span>Zero-PII Natal Dictionary</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{bundle.folderPath}</span>
          </div>
          <h1 className="font-serif text-3xl font-semibold text-[#1C1917]">
            {natalCore.birthLagna.sign} Lagna · {natalCore.birthRashi.sign} Rashi · {natalCore.birthStar.nakshatra} P
            {natalCore.birthStar.pada}
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#57534E] font-mono tabular-nums">
            <span>{vargasCatalog.totalCharts} Vargas ({vargasCatalog.restParsedCount} REST + {vargasCatalog.computedCount} Computed)</span>
            <span aria-hidden="true">·</span>
            <span>{dashaMasterTree.totalMds} MDs / {dashaMasterTree.totalPds} PDs</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onInspectPrompts('Venus', 'Saturn', 'Mercury')}
          className="inline-flex items-center gap-2 rounded-md bg-[#9A3412] px-4 py-2 text-xs font-medium text-[#FBF9F5] hover:bg-[#7C2D12] transition-colors whitespace-nowrap shrink-0"
        >
          <Layers className="w-3.5 h-3.5" />
          Inspect MD / AD / PD Prompts
        </button>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#EBE5D8] rounded-md w-fit">
        {(
          [
            ['core', 'Core, Houses & 7 Domains'],
            ['vargas', `Divisional Vargas (${vargasCatalog.totalCharts})`],
            ['strengths', 'Shadbala, SAV & Yogas'],
            ['dasha', 'Vimshottari Tree'],
            ['files', `Dictionary Files (${manifest.artifacts.length + 1})`],
          ] as Array<[AtlasTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
              tab === id ? 'bg-[#FBF9F5] text-[#1C1917] shadow-xs' : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: Core, Houses & 7 Domains */}
      {tab === 'core' && (
        <div className="space-y-10">
          {/* 7-Domain Natal Baseline */}
          <section className="space-y-4">
            <div className="flex items-baseline justify-between">
              <h2 className="font-serif text-xl font-semibold text-[#1C1917]">
                7-Domain Natal Baseline (Mapped from NATAL_V1)
              </h2>
              <span className="text-xs text-[#57534E]">Zero Transits</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {houseStrengthAndStars.domainBaseline7.map((d) => (
                <div key={d.domainId} className="border border-[#E5DFD3] bg-[#F3EFE6]/45 rounded-lg p-4 space-y-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#1C1917]">{d.domainName}</h3>
                    <span className="font-mono text-sm font-semibold tabular-nums text-[#9A3412]">
                      {d.promiseScore}%
                    </span>
                  </div>
                  <p className="text-xs text-[#57534E]">
                    {d.tier} · {d.houses.join(', ')} · {d.vargas.join('/')}
                  </p>
                  <p className="text-xs text-[#1C1917]/80 leading-relaxed">{d.detail}</p>
                </div>
              ))}
            </div>
          </section>

          {/* D1 Planetary Table */}
          <section className="space-y-4">
            <h2 className="font-serif text-xl font-semibold text-[#1C1917]">
              D1 Rashi & Bhava Chalit Planetary Positions
            </h2>
            <div className="overflow-x-auto border border-[#E5DFD3] rounded-lg">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[#F3EFE6] text-[#57534E] uppercase tracking-wider">
                  <tr>
                    <th className="px-3.5 py-2.5 font-semibold">Body</th>
                    <th className="px-3.5 py-2.5 font-semibold">Sign</th>
                    <th className="px-3.5 py-2.5 font-semibold">Houses</th>
                    <th className="px-3.5 py-2.5 font-semibold text-right">Degree</th>
                    <th className="px-3.5 py-2.5 font-semibold">Nakshatra / Pada</th>
                    <th className="px-3.5 py-2.5 font-semibold">Dignity & Flags</th>
                    <th className="px-3.5 py-2.5 font-semibold text-right">SAV / BAV</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5DFD3] bg-[#FBF9F5]">
                  {natalCore.bodies.map((b) => (
                    <tr key={b.body} className="hover:bg-[#F3EFE6]/50">
                      <td className="px-3.5 py-2.5 font-semibold text-[#1C1917] whitespace-nowrap">{b.body}</td>
                      <td className="px-3.5 py-2.5 text-[#1C1917] whitespace-nowrap">{b.sign}</td>
                      <td className="px-3.5 py-2.5 font-mono tabular-nums text-[#57534E] whitespace-nowrap">
                        {b.housesLabel}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono tabular-nums text-right text-[#1C1917] whitespace-nowrap">
                        {b.degree}
                      </td>
                      <td className="px-3.5 py-2.5 text-[#1C1917] whitespace-nowrap">
                        {b.nakshatra} <span className="font-mono text-[#57534E]">P{b.pada}</span>
                      </td>
                      <td className="px-3.5 py-2.5 text-[#57534E]">
                        {[
                          b.dignity,
                          b.retrograde ? 'Retrograde' : null,
                          b.combust ? `Combust (${b.combustOrb || ''})` : null,
                          b.neechaBhanga ? 'Neecha Bhanga' : null,
                        ]
                          .filter(Boolean)
                          .join(' · ') || '—'}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono tabular-nums text-right text-[#1C1917] whitespace-nowrap">
                        {b.sav ?? '—'} / {b.bav ?? '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Houses L1..L12 with Computed Bhava Chalit Cusp Nakshatra Padas */}
          <section className="space-y-4">
            <h2 className="font-serif text-xl font-semibold text-[#1C1917]">
              Houses L1–L12 & Computed Sripati Cusp Nakshatra Padas
            </h2>
            <div className="overflow-x-auto border border-[#E5DFD3] rounded-lg">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="bg-[#F3EFE6] text-[#57534E] uppercase tracking-wider">
                  <tr>
                    <th className="px-3.5 py-2.5 font-semibold">House</th>
                    <th className="px-3.5 py-2.5 font-semibold">Sign</th>
                    <th className="px-3.5 py-2.5 font-semibold">Lord & Placement</th>
                    <th className="px-3.5 py-2.5 font-semibold">BC Cusp & Computed Star/Pada</th>
                    <th className="px-3.5 py-2.5 font-semibold text-right">SAV</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5DFD3] bg-[#FBF9F5]">
                  {houseStrengthAndStars.houses.map((h) => (
                    <tr key={h.houseLabel} className="hover:bg-[#F3EFE6]/50">
                      <td className="px-3.5 py-2.5 font-mono font-semibold text-[#1C1917]">{h.houseLabel}</td>
                      <td className="px-3.5 py-2.5 text-[#1C1917]">{h.sign}</td>
                      <td className="px-3.5 py-2.5 text-[#57534E]">
                        <span className="font-medium text-[#1C1917]">{h.lord}</span> · {h.lordSitsText}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-[#1C1917]">
                        {h.bhavaChalitCusp
                          ? `${h.bhavaChalitCusp.sign} ${h.bhavaChalitCusp.degree} · ${h.bhavaChalitCusp.nakshatra} P${h.bhavaChalitCusp.pada} (${h.bhavaChalitCusp.nakshatraLord})`
                          : '—'}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono tabular-nums text-right">
                        <span
                          className={
                            h.savRating === 'Strong'
                              ? 'text-[#14532D] font-semibold'
                              : h.savRating === 'Friction'
                                ? 'text-[#9A3412] font-semibold'
                                : 'text-[#57534E]'
                          }
                        >
                          {h.sav} · {h.savRating}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: Complete Divisional Vargas D1-D144 */}
      {tab === 'vargas' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-4">
            <div className="flex items-center gap-1 p-1 bg-[#EBE5D8] rounded-md">
              {(
                [
                  ['all', `All (${vargasCatalog.totalCharts})`],
                  ['rest', `REST (${vargasCatalog.restParsedCount})`],
                  ['computed', `Computed (${vargasCatalog.computedCount})`],
                ] as const
              ).map(([mode, lbl]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setVargaFilter(mode)}
                  className={`flex-1 px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    vargaFilter === mode ? 'bg-[#FBF9F5] text-[#1C1917]' : 'text-[#57534E]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-[540px] overflow-y-auto pr-1">
              {filteredVargas.map((v) => {
                const isSelected = v.code === activeVarga?.code;
                return (
                  <button
                    key={v.code}
                    type="button"
                    onClick={() => setSelectedVargaCode(v.code)}
                    className={`text-left border rounded-md p-2.5 transition-colors ${
                      isSelected
                        ? 'border-[#9A3412] bg-[#9A3412]/5'
                        : 'border-[#E5DFD3] bg-[#FBF9F5] hover:bg-[#F3EFE6]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold text-[#1C1917]">{v.code}</span>
                      <span className="text-[10px] font-mono text-[#57534E]">
                        {v.source === 'REST_NATAL_V1' ? 'REST' : 'CALC'}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#57534E] truncate">{v.name}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {activeVarga && (
            <div className="lg:col-span-7 border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] p-6 space-y-5">
              <div className="border-b border-[#E5DFD3] pb-4 space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs text-[#57534E]">
                  <span className="font-mono font-semibold text-[#9A3412]">
                    {activeVarga.code} · {activeVarga.name}
                  </span>
                  <span className="font-mono">
                    {activeVarga.source === 'REST_NATAL_V1'
                      ? 'Parsed from REST NATAL_V1'
                      : 'Computed from D1 Sidereal Longitudes'}
                  </span>
                </div>
                <p className="font-serif text-xl font-semibold text-[#1C1917]">
                  Varga Lagna: {activeVarga.lagna.sign} {activeVarga.lagna.degree} ·{' '}
                  {activeVarga.lagna.nakshatra} P{activeVarga.lagna.pada}
                </p>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead className="text-[#57534E] uppercase tracking-wider border-b border-[#E5DFD3]">
                    <tr>
                      <th className="py-2 pr-3 font-semibold">Body</th>
                      <th className="py-2 pr-3 font-semibold">House</th>
                      <th className="py-2 pr-3 font-semibold">Sign</th>
                      <th className="py-2 pr-3 font-semibold text-right">Degree</th>
                      <th className="py-2 font-semibold">Nakshatra / Pada</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5DFD3]">
                    {activeVarga.bodies.map((b) => (
                      <tr key={b.body}>
                        <td className="py-2 pr-3 font-semibold text-[#1C1917]">
                          {b.body}
                          {b.retrograde ? ' (R)' : ''}
                        </td>
                        <td className="py-2 pr-3 font-mono tabular-nums text-[#1E3A8A]">
                          H{b.houseFromVargaLagna}
                        </td>
                        <td className="py-2 pr-3 text-[#1C1917]">{b.sign}</td>
                        <td className="py-2 pr-3 font-mono tabular-nums text-right text-[#1C1917]">
                          {b.degree}
                        </td>
                        <td className="py-2 text-[#57534E]">
                          {b.nakshatra} <span className="font-mono">P{b.pada}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Shadbala, SAV/BAV & Yogas */}
      {tab === 'strengths' && (
        <div className="space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="border border-[#E5DFD3] rounded-lg p-5 bg-[#FBF9F5] space-y-4">
              <h2 className="font-serif text-lg font-semibold text-[#1C1917]">Shadbala & Ishta/Kashta</h2>
              <table className="w-full text-left text-xs border-collapse">
                <thead className="border-b border-[#E5DFD3] text-[#57534E]">
                  <tr>
                    <th className="py-2">Planet</th>
                    <th className="py-2 text-right">Ratio</th>
                    <th className="py-2 text-right">Strength</th>
                    <th className="py-2 text-right">Ishta / Kashta</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5DFD3]">
                  {ashtakavargaAndBalas.shadbala.map((s) => (
                    <tr key={s.planet}>
                      <td className="py-2 font-semibold text-[#1C1917]">{s.planet}</td>
                      <td className="py-2 text-right font-mono tabular-nums">{s.ratio.toFixed(2)}</td>
                      <td className="py-2 text-right font-mono tabular-nums">
                        {s.percent}% · {s.strengthLabel}
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums text-[#57534E]">
                        {s.ishta} / {s.kashta}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="border border-[#E5DFD3] rounded-lg p-5 bg-[#FBF9F5] space-y-4">
              <h2 className="font-serif text-lg font-semibold text-[#1C1917]">Yogas, Doshas & Jaimini</h2>
              <div className="space-y-3 text-xs">
                <div>
                  <span className="font-semibold uppercase tracking-wider text-[#57534E]">Raja & General Yogas</span>
                  <ul className="mt-1 space-y-1 text-[#1C1917]">
                    {[...ashtakavargaAndBalas.yogasAndDoshas.rajaYogas, ...ashtakavargaAndBalas.yogasAndDoshas.generalYogas].map(
                      (y) => (
                        <li key={y}>• {y}</li>
                      )
                    )}
                  </ul>
                </div>
                <div>
                  <span className="font-semibold uppercase tracking-wider text-[#57534E]">Doshas</span>
                  <ul className="mt-1 space-y-1 text-[#9A3412]">
                    {ashtakavargaAndBalas.yogasAndDoshas.doshas.map((d) => (
                      <li key={d}>• {d}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <span className="font-semibold uppercase tracking-wider text-[#57534E]">Karakamsa & Arudhas</span>
                  <p className="mt-1 font-mono text-[#1C1917]">Karakamsa: {ashtakavargaAndBalas.jaimini.karakamsa}</p>
                  <p className="mt-1 font-mono text-[#57534E]">
                    {Object.entries(ashtakavargaAndBalas.jaimini.arudhaPadas)
                      .map(([k, v]) => `${k}=${v}`)
                      .join(' · ')}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Vimshottari Tree */}
      {tab === 'dasha' && (
        <div className="space-y-4">
          <div className="flex items-baseline justify-between">
            <h2 className="font-serif text-xl font-semibold text-[#1C1917]">
              Complete Vimshottari Tree ({dashaMasterTree.totalMds} MDs · {dashaMasterTree.totalPds} PDs)
            </h2>
            <span className="text-xs text-[#57534E]">Click any AD or PD to preview its prompts</span>
          </div>

          <div className="space-y-2">
            {dashaMasterTree.mahadashas.map((md) => {
              const isMdOpen = expandedMd === md.mdLord;
              return (
                <div key={md.index} className="border border-[#E5DFD3] rounded-lg bg-[#FBF9F5]">
                  <button
                    type="button"
                    onClick={() => setExpandedMd(isMdOpen ? '' : md.mdLord)}
                    className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-[#F3EFE6]/60"
                  >
                    <div className="flex items-center gap-2.5">
                      {isMdOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      <span className="font-semibold text-sm text-[#1C1917]">
                        MD #{md.index}: {md.mdLord}
                      </span>
                      <span className="font-mono text-xs tabular-nums text-[#57534E]">
                        {md.startDate} .. {md.endDate} ({md.days}d)
                      </span>
                    </div>
                    <span className="text-xs text-[#57534E] font-mono">{md.ads.length} ADs</span>
                  </button>

                  {isMdOpen && (
                    <div className="border-t border-[#E5DFD3] divide-y divide-[#E5DFD3] bg-[#F3EFE6]/30">
                      {md.ads.map((ad) => {
                        const isAdOpen = expandedAd === ad.code;
                        return (
                          <div key={ad.code}>
                            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-2.5">
                              <button
                                type="button"
                                onClick={() => setExpandedAd(isAdOpen ? '' : ad.code)}
                                className="flex items-center gap-2 text-left text-xs font-medium text-[#1C1917]"
                              >
                                {isAdOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                                <span>
                                  AD #{ad.code}: {ad.mdLord}–{ad.adLord}
                                </span>
                                <span className="font-mono tabular-nums text-[#57534E]">
                                  {ad.startDate} .. {ad.endDate} ({ad.days}d)
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onInspectPrompts(ad.mdLord, ad.adLord, ad.pds[0]?.pdLord || ad.adLord)
                                }
                                className="text-xs font-medium text-[#9A3412] hover:underline whitespace-nowrap"
                              >
                                Preview MD / AD / PD Prompts
                              </button>
                            </div>

                            {isAdOpen && (
                              <div className="px-10 pb-3 pt-1 grid grid-cols-1 md:grid-cols-3 gap-2">
                                {ad.pds.map((pd) => (
                                  <button
                                    key={pd.index}
                                    type="button"
                                    onClick={() => onInspectPrompts(pd.mdLord, pd.adLord, pd.pdLord)}
                                    className="text-left border border-[#E5DFD3] bg-[#FBF9F5] rounded px-3 py-2 hover:border-[#9A3412] transition-colors"
                                  >
                                    <div className="text-xs font-semibold text-[#1C1917]">
                                      PD #{pd.index}: {pd.pdLord}
                                    </div>
                                    <div className="font-mono text-[11px] tabular-nums text-[#57534E]">
                                      {pd.startDate} .. {pd.endDate} ({pd.days}d)
                                    </div>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 5: Saved Dictionary Files */}
      {tab === 'files' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 divide-y divide-[#E5DFD3] border border-[#E5DFD3] rounded-lg bg-[#FBF9F5]">
            {[
              {
                fileName: 'layer1/manifest.json',
                layer: '1B',
                description: 'Artifact index, age bracket, REST source & Varga summary',
                bytes: 0,
              },
              ...manifest.artifacts,
            ].map((art) => (
              <div key={art.fileName} className="p-4 flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 text-xs">
                    <FileCode className="w-3.5 h-3.5 text-[#9A3412] shrink-0" />
                    <span className="font-mono font-semibold text-[#1C1917] truncate">{art.fileName}</span>
                  </div>
                  <p className="text-xs text-[#57534E] leading-relaxed">{art.description}</p>
                  {art.bytes > 0 && (
                    <p className="font-mono text-[11px] tabular-nums text-[#57534E]">
                      Layer {art.layer} · {(art.bytes / 1024).toFixed(1)} KB
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleInspectFile(art.fileName)}
                  className="inline-flex items-center gap-1 rounded border border-[#D6CEBE] px-2.5 py-1 text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE6] whitespace-nowrap shrink-0"
                >
                  <Eye className="w-3 h-3" />
                  Inspect
                </button>
              </div>
            ))}
          </div>

          <div className="lg:col-span-7 border border-[#E5DFD3] rounded-lg bg-[#FBF9F5] p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-[#E5DFD3] pb-2">
              <span className="font-mono text-xs font-semibold text-[#1C1917]">
                {inspectedFile || 'Select a dictionary file to inspect'}
              </span>
              {loadingFile && <span className="text-xs text-[#57534E]">Loading...</span>}
            </div>
            <pre className="max-h-[540px] overflow-auto font-mono text-[11px] leading-relaxed text-[#1C1917] whitespace-pre-wrap">
              {inspectedContent || 'Click "Inspect" on any saved Layer 1 artifact on the left.'}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
