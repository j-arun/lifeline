import {
  LIFELINE_DOMAINS,
  type AdCacheArtifact,
  type AgeBracket,
  type AshtakavargaAndBalasArtifact,
  type DashaMasterTreeArtifact,
  type DomainDefinition,
  type DomainId,
  type EventTriggerEntry,
  type HouseStrengthAndStarsArtifact,
  type MdCacheArtifact,
  type NatalCoreArtifact,
  type PdDomainLedgerArtifact,
  type PdNode,
  type PromptBlueprintPreview,
  type VargasCatalogArtifact,
} from '../src/shared/lifeline.ts';

function formatDomainScenarioTaxonomy(): string {
  return LIFELINE_DOMAINS.map((d) => {
    const scenarioLines = d.scenarios
      .map((s) => `    - ${s.id} (${s.label}): ${s.description}`)
      .join('\n');
    return `  * DOMAIN [${d.id}] — ${d.name}\n    Houses: ${d.houses.join(', ')} | Key Vargas: ${d.vargas.join(', ')} | Karakas: ${d.karakas.join(', ')}\n${scenarioLines}`;
  }).join('\n\n');
}

export function buildCompactNatalSlice(
  natalCore: NatalCoreArtifact,
  houseStrength: HouseStrengthAndStarsArtifact,
  balas: AshtakavargaAndBalasArtifact,
  vargas: VargasCatalogArtifact,
  focusVargaCodes: string[]
): string {
  const planetsSummary = natalCore.bodies
    .map(
      (b) =>
        `${b.body}: ${b.sign} (${b.housesLabel}, ${b.degree}, ${b.nakshatra} P${b.pada}) | Owns:${b.owns.join(',') || '-'} | ${b.dignity || '-'} ${b.retrograde ? '[R]' : ''} ${b.combust ? '[Comb]' : ''} ${b.neechaBhanga ? `[${b.neechaBhanga}]` : ''} | SAV:${b.sav ?? '-'}/BAV:${b.bav ?? '-'} | Conj:${b.conjunct.join(',') || '-'} | AspL:${b.aspectsL.join(',') || '-'} | AspBy:${b.aspectedBy.join(',') || '-'}`
    )
    .join('\n');

  const housesSummary = houseStrength.houses
    .map(
      (h) =>
        `${h.houseLabel} (${h.sign}) SAV:${h.sav} [${h.savRating}] | Lord:${h.lord} (${h.lordSitsText}) | Occ:${h.occupants.join(',') || '-'} | AspBy:${h.aspectedBy.join(',') || '-'} | BC Cusp:${h.bhavaChalitCusp ? `${h.bhavaChalitCusp.sign} ${h.bhavaChalitCusp.degree} (${h.bhavaChalitCusp.nakshatra} P${h.bhavaChalitCusp.pada})` : '-'}`
    )
    .join('\n');

  const domainBaselineSummary = houseStrength.domainBaseline7
    .map((d) => `${d.domainId} (${d.domainName}): ${d.promiseScore}% [${d.tier}] | ${d.detail}`)
    .join('\n');

  const selectedVargas = vargas.charts
    .filter((c) => focusVargaCodes.includes(c.code))
    .map((c) => {
      const placements = c.bodies
        .map(
          (b) =>
            `${b.body}@H${b.houseFromVargaLagna}(${b.sign} ${b.nakshatra} P${b.pada}${b.retrograde ? ',R' : ''})`
        )
        .join(', ');
      return `${c.code} (${c.name}) Lagna=${c.lagna.sign} ${c.lagna.degree}: ${placements}`;
    })
    .join('\n');

  const shadbalaLine = balas.shadbala
    .map((s) => `${s.planet}:${s.ratio}(${s.strengthLabel}, Ishta:${s.ishta}/Kashta:${s.kashta})`)
    .join(' | ');

  const yogasLine = [
    ...balas.yogasAndDoshas.rajaYogas.map((y) => `Raja: ${y}`),
    ...balas.yogasAndDoshas.generalYogas.map((y) => `Yoga: ${y}`),
    ...balas.yogasAndDoshas.doshas.map((y) => `Dosha: ${y}`),
  ].join('\n');

  return [
    `[PROFILE — ZERO PII]`,
    `ProfileCode: ${natalCore.profileCode}`,
    `BirthLagna: ${natalCore.birthLagna.sign} ${natalCore.birthLagna.degree} (${natalCore.birthLagna.nakshatra} P${natalCore.birthLagna.pada})`,
    `BirthRashi: ${natalCore.birthRashi.sign} | JanmaStar: ${natalCore.birthStar.nakshatra} (Lord: ${natalCore.birthStar.lord}) P${natalCore.birthStar.pada}`,
    ``,
    `[D1 PLANETARY MATRIX]`,
    planetsSummary,
    ``,
    `[HOUSES L1-L12, SAV & BHAVA CHALIT CUSP NAKSHATRA PADAS]`,
    housesSummary,
    ``,
    `[7-DOMAIN NATAL BASELINE]`,
    domainBaselineSummary,
    ``,
    `[KEY DIVISIONAL CHARTS (${focusVargaCodes.join(', ')})]`,
    selectedVargas,
    ``,
    `[SHADBALA & JAIMINI]`,
    shadbalaLine,
    `Karakas: ${Object.entries(balas.jaimini.charaKarakas)
      .map(([k, v]) => `${k}=${v}`)
      .join(' | ')}`,
    `Arudhas: ${Object.entries(balas.jaimini.arudhaPadas)
      .map(([k, v]) => `${k}=${v}`)
      .join(' | ')} | Karakamsa: ${balas.jaimini.karakamsa}`,
    ``,
    `[YOGAS & DOSHAS]`,
    yogasLine,
  ].join('\n');
}

const FOCUS_VARGAS = [
  'D1',
  'D2',
  'D4',
  'D6',
  'D7',
  'D8',
  'D9',
  'D10',
  'D11',
  'D12',
  'D20',
  'D24',
  'D30',
  'D60',
];

export function buildMdGenerationPrompt(params: {
  natalCore: NatalCoreArtifact;
  houseStrength: HouseStrengthAndStarsArtifact;
  balas: AshtakavargaAndBalasArtifact;
  dashaTree: DashaMasterTreeArtifact;
  vargas: VargasCatalogArtifact;
  mdLord: string;
  ageBracket: AgeBracket;
  customPrompt?: string;
}): { systemInstruction: string; userPrompt: string; outputSchemaJson: string } {
  const { natalCore, houseStrength, balas, dashaTree, vargas, mdLord, ageBracket, customPrompt } =
    params;

  const targetMd =
    dashaTree.mahadashas.find((m) => m.mdLord.toLowerCase() === mdLord.toLowerCase()) ||
    dashaTree.mahadashas[0];

  const compactNatal = buildCompactNatalSlice(natalCore, houseStrength, balas, vargas, FOCUS_VARGAS);
  const taxonomyText = formatDomainScenarioTaxonomy();
  const totalScenarios = LIFELINE_DOMAINS.reduce((acc, d) => acc + d.scenarios.length, 0);

  const systemInstruction = [
    `You are the Lifeline Layer-2 Mahadasha (MD) Promise Engine.`,
    `CRITICAL RULES:`,
    `1. NATAL-ONLY & NO MOON TRANSITS: Base the MD Cache strictly on static Natal Blueprint + Vimshottari MD Lordship/Placement/Drishti/Dispositor/Vargas/Strength. Moon transits and Gochara transits are NEVER included in MD Cache.`,
    `2. ZERO PII: Never mention or infer name, exact date of birth, city, or personal identity.`,
    `3. AGE BRACKET CALIBRATION: Calibrate likelihood, life-stage plausibility, and scenario weighting to the Age Bracket ${ageBracket.from}–${ageBracket.to} years provided for this MD Cache, while still populating EVERY scenario branch cleanly because private status is unknown.`,
    `4. EXHAUSTIVE 7-DOMAIN / 27-SCENARIO COVERAGE: Return valid JSON containing ALL 7 domains and ALL ${totalScenarios} Scenario IDs (S1.1 through S7.4). Never skip a scenario even if dormant—explicitly label dormant branches.`,
    `5. STABLE CORRIDOR IDS: Format Corridor_IDs as <MD3>-<DOMAIN3>-<SCENARIO_ID>-C1 (e.g., VEN-REL-S3.4-C1).`,
  ].join('\n');

  const userPromptParts = [
    `### TASK: GENERATE ONE-TIME LAYER-2 MAHADASHA (MD) CACHE`,
    `Target Mahadasha: ${targetMd?.mdLord || mdLord} MD (${targetMd?.startDate || ''}..${targetMd?.endDate || ''}, ${targetMd?.days || 0} days)`,
    `Age Bracket For This MD: ${ageBracket.from} to ${ageBracket.to} years`,
    ``,
    `### COMPLETE 7-DOMAIN & 27-SCENARIO TAXONOMY (MUST COVER ALL 27 SCENARIOS)`,
    taxonomyText,
    ``,
    `### NATAL DICTIONARY BLUEPRINT (LAYER 1B COMPACT SLICE)`,
    compactNatal,
  ];

  if (customPrompt && customPrompt.trim()) {
    userPromptParts.push(``, `### USER MD PROMPT FOCUS`, customPrompt.trim());
  }

  const outputSchemaJson = JSON.stringify(
    {
      layer: 'LAYER_2_MD_CACHE',
      profileCode: natalCore.profileCode,
      mdLord: targetMd?.mdLord || mdLord,
      mdSpan: `${targetMd?.startDate || ''}..${targetMd?.endDate || ''}`,
      ageBracket,
      transitIncluded: false,
      mdLordProfile: {
        d1Placement: 'string',
        ownsHouses: ['L6', 'L11'],
        nakshatraDispositorChain: 'string',
        shadbalaAndVimsopaka: 'string',
        macroTheme: 'string',
      },
      domains: [
        {
          domainId: 'career',
          domainName: 'Career & Authority',
          baselinePromiseScore: 76,
          scenarios: [
            {
              scenarioId: 'S1.1',
              scenarioLabel: 'Unemployed / Job Seeker / Restart',
              corridorId: 'VEN-CAR-S1.1-C1',
              polarity: 'Supportive | Mixed | Friction | Dormant',
              ageRelevance: 'Primary | Plausible | Low-Relevance',
              activatedHouses: ['L10', 'L6', 'L11'],
              vargaConfirmations: ['D1', 'D9', 'D10'],
              macroPromise: '2-3 sentence MD-level Jyotish promise for this scenario...',
            },
          ],
        },
      ],
    },
    null,
    2
  );

  userPromptParts.push(
    ``,
    `### REQUIRED JSON OUTPUT FORMAT (MATCH THIS SCHEMA EXACTLY)`,
    outputSchemaJson
  );

  return {
    systemInstruction,
    userPrompt: userPromptParts.join('\n'),
    outputSchemaJson,
  };
}

export function buildAdGenerationPrompt(params: {
  natalCore: NatalCoreArtifact;
  houseStrength: HouseStrengthAndStarsArtifact;
  balas: AshtakavargaAndBalasArtifact;
  dashaTree: DashaMasterTreeArtifact;
  vargas: VargasCatalogArtifact;
  mdLord: string;
  adLord: string;
  ageBracket: AgeBracket;
  mdCache: MdCacheArtifact | null;
  noMoonMacroTransit?: string;
  customPrompt?: string;
}): { systemInstruction: string; userPrompt: string; outputSchemaJson: string } {
  const {
    natalCore,
    houseStrength,
    balas,
    dashaTree,
    vargas,
    mdLord,
    adLord,
    ageBracket,
    mdCache,
    noMoonMacroTransit,
    customPrompt,
  } = params;

  const targetMd =
    dashaTree.mahadashas.find((m) => m.mdLord.toLowerCase() === mdLord.toLowerCase()) ||
    dashaTree.mahadashas[0];
  const targetAd =
    targetMd?.ads.find((a) => a.adLord.toLowerCase() === adLord.toLowerCase()) || targetMd?.ads[0];

  const compactNatal = buildCompactNatalSlice(natalCore, houseStrength, balas, vargas, FOCUS_VARGAS);
  const taxonomyText = formatDomainScenarioTaxonomy();
  const totalScenarios = LIFELINE_DOMAINS.reduce((acc, d) => acc + d.scenarios.length, 0);

  const systemInstruction = [
    `You are the Lifeline Layer-3 Antardasha (AD) Unfolding & Non-Moon Macro Correlation Engine.`,
    `CRITICAL RULES:`,
    `1. NO MOON TRANSITS: Moon transits are ALWAYS excluded at the AD layer so the entire multi-year AD fits cleanly inside the prompt boundary. ${
      noMoonMacroTransit
        ? 'Correlate the Moon-stripped macro transits (Jupiter, Saturn, Rahu/Ketu, Sun, Mars, Mercury, Venus, Double Transits, Ingress/STA) with the AD natal promise.'
        : 'Base this AD Cache strictly on natal MD+AD promise (Zero Moon Transits).'
    }`,
    `2. INHERIT CORRIDOR IDS: Link every scenario across ALL 7 domains & ${totalScenarios} scenarios back to its parent MD Corridor_ID and classify AD activationState: Peak_Trigger | Opening | Mixed_Tension | Blocked | Dormant.`,
    `3. COMPUTE ADCHAMBER & FULL AD CAPABILITY: Evaluate ${targetAd?.adLord || adLord} both where it sits AND across houses it rules, aspects, joins, and activates in Vargas relative to ${targetMd?.mdLord || mdLord} (5/9, 3/11, 6/8, 2/12 axis).`,
    `4. AGE BRACKET CALIBRATION: Calibrate narratives to Age Bracket ${ageBracket.from}–${ageBracket.to} years.`,
  ].join('\n');

  const mdSummaryBlock = mdCache
    ? JSON.stringify(mdCache, null, 2)
    : `{{LAYER_2_MD_CACHE_JSON_FOR_${(targetMd?.mdLord || mdLord).toUpperCase()}}}`;

  const userPromptParts = [
    `### TASK: GENERATE ONE-TIME LAYER-3 ANTARDASHA (AD) CACHE`,
    `Parent Mahadasha: ${targetMd?.mdLord || mdLord} (${targetMd?.startDate || ''}..${targetMd?.endDate || ''})`,
    `Target Antardasha: ${targetMd?.mdLord || mdLord} > ${targetAd?.adLord || adLord} (${targetAd?.startDate || ''}..${targetAd?.endDate || ''}, ${targetAd?.days || 0} days)`,
    `Age Bracket For This AD: ${ageBracket.from} to ${ageBracket.to} years`,
    ``,
    `### PARENT MD CACHE CONTEXT (LAYER 2)`,
    mdSummaryBlock,
    ``,
    `### COMPLETE 7-DOMAIN & 27-SCENARIO TAXONOMY (MUST MAP ALL 27 SCENARIOS)`,
    taxonomyText,
    ``,
    `### NATAL DICTIONARY BLUEPRINT (LAYER 1B COMPACT SLICE)`,
    compactNatal,
    ``,
    `### ALL ${targetAd?.pds.length || 9} PRATYANTARDASHA (PD) SLICES INSIDE THIS AD`,
    (targetAd?.pds || [])
      .map((p) => `  - PD #${p.index}: ${p.mdLord} > ${p.adLord} > ${p.pdLord} | ${p.startDate}..${p.endDate} (${p.days}d)`)
      .join('\n'),
  ];

  if (customPrompt && customPrompt.trim()) {
    userPromptParts.push(``, `### USER AD PROMPT FOCUS`, customPrompt.trim());
  }

  if (noMoonMacroTransit) {
    userPromptParts.push(
      ``,
      `### AD MACRO TRANSIT TIMELINE (NO MOON — SLOW/FAST PLANETS, DOUBLE TRANSIT, INGRESS, STA)`,
      noMoonMacroTransit.slice(0, 85000)
    );
  }

  const outputSchemaJson = JSON.stringify(
    {
      layer: 'LAYER_3_AD_CACHE',
      profileCode: natalCore.profileCode,
      mdLord: targetMd?.mdLord || mdLord,
      adLord: targetAd?.adLord || adLord,
      adSpan: `${targetAd?.startDate || ''}..${targetAd?.endDate || ''}`,
      ageBracket,
      transitIncluded: Boolean(noMoonMacroTransit),
      adChamber: {
        adLordPlacement: 'string',
        ruledHouses: ['L2', 'L3'],
        mdAdAxis: '6/8 | 5/9 | 3/11 | etc.',
        netChamberTone: 'string',
      },
      macroTransitHighlights: [
        'Crisp bullet summary of key slow-planet double transits, ingresses & STA events across the AD...',
      ],
      domains: [
        {
          domainId: 'career',
          scenarios: [
            {
              scenarioId: 'S1.1',
              parentCorridorId: 'VEN-CAR-S1.1-C1',
              adCorridorId: 'VEN-SAT-CAR-S1.1',
              activationState: 'Peak_Trigger | Opening | Mixed_Tension | Blocked | Dormant',
              adUnfoldingNarrative: '2-3 sentence AD unfolding promise across this scenario...',
            },
          ],
        },
      ],
    },
    null,
    2
  );

  userPromptParts.push(``, `### REQUIRED JSON OUTPUT FORMAT`, outputSchemaJson);

  return {
    systemInstruction,
    userPrompt: userPromptParts.join('\n'),
    outputSchemaJson,
  };
}

export function buildPdLedgerPrompt(params: {
  natalCore: NatalCoreArtifact;
  houseStrength: HouseStrengthAndStarsArtifact;
  balas: AshtakavargaAndBalasArtifact;
  vargas: VargasCatalogArtifact;
  mdLord: string;
  adLord: string;
  pdNode: PdNode;
  domain: DomainDefinition;
  adCache: AdCacheArtifact | null;
  adMacroNoMoonSummary: string;
  pdTransitWithMoon: string;
}): { systemInstruction: string; userPrompt: string; outputSchemaJson: string } {
  const {
    natalCore,
    houseStrength,
    balas,
    vargas,
    mdLord,
    adLord,
    pdNode,
    domain,
    adCache,
    adMacroNoMoonSummary,
    pdTransitWithMoon,
  } = params;

  const domainVargas = Array.from(new Set(['D1', 'D9', ...domain.vargas, 'D60']));
  const compactNatal = buildCompactNatalSlice(
    natalCore,
    houseStrength,
    balas,
    vargas,
    domainVargas
  );
  const pdNatalBody = natalCore.bodies.find(
    (b) => b.body.toLowerCase() === pdNode.pdLord.toLowerCase()
  );

  const adDomainScenarios =
    adCache?.domains.find((d) => d.domainId === domain.id)?.scenarios || [];

  const systemInstruction = [
    `You are the Lifeline Layer-4/5 Per-Domain PD Event-Trigger Ledger Engine for [${domain.name.toUpperCase()}] (${domain.id}.json).`,
    `ARCHITECTURAL DESIGN RULES:`,
    `1. SINGLE-DOMAIN DEDICATED EVENT LEDGER: PD Cache is the layer that creates the actionable Event Ledgers. Generate event triggers STRICTLY for domainId="${domain.id}" (${domain.name}) and its scenarios (${domain.scenarios.map((s) => s.id).join(', ')}) so this standalone JSON ledger file can be consumed cleanly by downstream Private & Public LLMs.`,
    `2. MOON TRANSITS ALWAYS INCLUDED AT PD LEVEL: Multi-year MD Cache and AD Cache always exclude Moon transits. NOW in PD Cache (${pdNode.days}-day ${pdNode.pdLord} PD), Moon transits ARE ALWAYS INCLUDED ([LUNAR], Tara Bala T1–T9, Chandra Bala, Chandrashtama, PAR Moon<->..., and G1/G2/G3 MoonStar & Moon7thAsp Gate hits) to pinpoint exact trigger dates.`,
    `3. PD FULL NATAL CAPABILITY (BEYOND WHERE PD SITS): Evaluate ${pdNode.pdLord} across EVERY house it owns (L#/M#), aspects via Drishti, shares via conjunction, anchors via Nakshatra dispositor & G1/G2/G3 gates, and activates across ${domain.vargas.join(', ')}.`,
    `4. PRIMARY DATE TRIGGERS & COMPREHENSIVE DOMAIN DENSITY: Prioritize PAR Moon<->... exchanges and G1/G2/G3 Gate hits combined with SD transitions, Planetary Ingresses, STA stations, and Chandra Bala shifts to emit 15–30 concrete dated EventTriggerEntry objects covering ALL scenarios in ${domain.id} (${domain.scenarios.map((s) => s.id).join(', ')}) across this PD.`,
    `5. ZERO PII & HONEST GROUNDING: Every dateWindow MUST fall inside or overlap ${pdNode.startDate}..${pdNode.endDate} based on real triggers in the Moon-included PD transit slice.`,
  ].join('\n');

  const userPrompt = [
    `### TASK: GENERATE DOMAIN EVENT LEDGER SLICE FOR "${domain.id}.json" — PD #${pdNode.index}`,
    `Dasha Slice: ${mdLord} MD > ${adLord} AD > ${pdNode.pdLord} PD`,
    `PD Date Window: ${pdNode.startDate}..${pdNode.endDate} (${pdNode.days} days)`,
    `Target Domain: ${domain.name} (${domain.id}) | Relevant Houses: ${domain.houses.join(', ')} | Vargas: ${domain.vargas.join(', ')} | Karakas: ${domain.karakas.join(', ')}`,
    ``,
    `### ALL SCENARIOS INSIDE THIS DOMAIN (COVER EVERY APPLICABLE SCENARIO)`,
    domain.scenarios.map((s) => `- ${s.id} (${s.label}): ${s.description}`).join('\n'),
    ``,
    `### PD LORD FULL NATAL CAPABILITY SNAPSHOT`,
    pdNatalBody
      ? `${pdNatalBody.body}: Sits in ${pdNatalBody.sign} (${pdNatalBody.housesLabel}, ${pdNatalBody.nakshatra} P${pdNatalBody.pada}) | Owns:${pdNatalBody.owns.join(',') || '-'} | AspectsL:${pdNatalBody.aspectsL.join(',') || '-'} | Conjunct:${pdNatalBody.conjunct.join(',') || '-'} | AspectedBy:${pdNatalBody.aspectedBy.join(',') || '-'} | Dignity:${pdNatalBody.dignity}`
      : `${pdNode.pdLord} placement from Layer 1B`,
    ``,
    `### LAYER-3 AD CONTEXT FOR ${domain.id.toUpperCase()}`,
    JSON.stringify(
      {
        adChamber: adCache?.adChamber || `{{ADCHAMBER_${mdLord}_${adLord}}}`,
        macroTransitHighlights: adCache?.macroTransitHighlights || [],
        domainScenarios:
          adDomainScenarios.length > 0
            ? adDomainScenarios
            : `{{AD_CACHE_SCENARIOS_FOR_${domain.id.toUpperCase()}}}`,
      },
      null,
      2
    ),
    ``,
    `### NATAL BLUEPRINT SLICE (DOMAIN VARGAS: ${domainVargas.join(', ')})`,
    compactNatal,
    ``,
    `### AD MACRO TRANSITS (NO MOON — SLOW PLANETS & DOUBLE TRANSIT CONTEXT)`,
    adMacroNoMoonSummary || 'Use slow planets inside PD slice below.',
    ``,
    `### PD TRANSIT SLICE (FULL MOON INCLUDED: [LUNAR], PAR Moon<->..., G1-G3 GATES & TRIGGER WINDOWS)`,
    pdTransitWithMoon.slice(0, 62000),
    ``,
    `### REQUIRED JSON OUTPUT FORMAT (FOR ${domain.id}.json)`,
    JSON.stringify(
      {
        pdIndex: pdNode.index,
        pdLord: pdNode.pdLord,
        pdSpan: `${pdNode.startDate}..${pdNode.endDate}`,
        pdCapabilitySummary: `2-3 sentences summarizing ${pdNode.pdLord}'s full natal & Varga capability for ${domain.name}.`,
        triggers: [
          {
            triggerId: `PD${pdNode.index}-${domain.id.slice(0, 3).toUpperCase()}-001`,
            pdIndex: pdNode.index,
            pdLord: pdNode.pdLord,
            domainId: domain.id,
            scenarioId: domain.scenarios[0]?.id || 'S1.1',
            corridorId: `${mdLord.slice(0, 3).toUpperCase()}-${adLord.slice(0, 3).toUpperCase()}-${domain.id.slice(0, 3).toUpperCase()}`,
            dateWindow: `${pdNode.startDate}..${pdNode.endDate}`,
            primaryTrigger: 'GATE_G2 + PAR Moon<->Jupiter',
            lunarContext: 'Sampat T2 | CB:Fav',
            polarity: 'Supportive | Breakthrough | Mixed | Caution | Friction',
            eventDescription: `Concrete 2-line event trigger strictly for ${domain.name} (${domain.scenarios[0]?.id}) in this date window.`,
          },
        ],
      },
      null,
      2
    ),
  ].join('\n');

  return {
    systemInstruction,
    userPrompt,
    outputSchemaJson: JSON.stringify(
      {
        pdIndex: pdNode.index,
        pdLord: pdNode.pdLord,
        pdSpan: `${pdNode.startDate}..${pdNode.endDate}`,
        pdCapabilitySummary: 'string',
        triggers: [
          {
            triggerId: 'string',
            pdIndex: pdNode.index,
            pdLord: pdNode.pdLord,
            domainId: domain.id,
            scenarioId: domain.scenarios.map((s) => s.id).join(' | '),
            corridorId: 'string',
            dateWindow: 'YYYY-MM-DD..YYYY-MM-DD',
            primaryTrigger: 'PAR Moon<->... / Gate G1-G3 / Ingress / STA / SD',
            lunarContext: 'Tara Bala + Chandra Bala',
            polarity: 'Supportive | Breakthrough | Mixed | Caution | Friction',
            eventDescription: 'string',
          },
        ],
      },
      null,
      2
    ),
  };
}

export function buildConsolidatedPromptText(params: {
  systemInstruction: string;
  userPrompt: string;
}): string {
  return [
    `[SYSTEM ROLE & STRICT RULES]`,
    params.systemInstruction.trim(),
    ``,
    `================================================================================`,
    ``,
    params.userPrompt.trim(),
    ``,
    `================================================================================`,
    `MANUAL FALLBACK OUTPUT RULES (CRITICAL):`,
    `- Return ONLY ONE complete, valid JSON object matching the REQUIRED JSON OUTPUT FORMAT above.`,
    `- Do NOT skip domains, scenarios, or truncate the JSON response.`,
    `- You may paste your response directly back into Lifeline as-is.`,
  ].join('\n');
}

export function buildConsolidatedPdDomainFallbackPrompt(params: {
  natalCore: NatalCoreArtifact;
  houseStrength: HouseStrengthAndStarsArtifact;
  balas: AshtakavargaAndBalasArtifact;
  vargas: VargasCatalogArtifact;
  mdLord: string;
  adLord: string;
  pdsWithSlices: Array<{ pdNode: PdNode; pdTransitWithMoon: string }>;
  domain: DomainDefinition;
  adCache: AdCacheArtifact | null;
  adMacroNoMoonSummary: string;
}): { systemInstruction: string; userPrompt: string; outputSchemaJson: string } {
  const {
    natalCore,
    houseStrength,
    balas,
    vargas,
    mdLord,
    adLord,
    pdsWithSlices,
    domain,
    adCache,
    adMacroNoMoonSummary,
  } = params;

  const domainVargas = Array.from(new Set(['D1', 'D9', ...domain.vargas, 'D60']));
  const compactNatal = buildCompactNatalSlice(
    natalCore,
    houseStrength,
    balas,
    vargas,
    domainVargas
  );

  const adDomainScenarios =
    adCache?.domains.find((d) => d.domainId === domain.id)?.scenarios || [];

  const perPdCharBudget = Math.max(
    4500,
    Math.floor(72000 / Math.max(1, pdsWithSlices.length))
  );

  const systemInstruction = [
    `You are the Lifeline Layer-4/5 Consolidated Per-Domain PD Event-Trigger Ledger Engine for [${domain.name.toUpperCase()}] (${domain.id}.json).`,
    `ARCHITECTURAL DESIGN RULES:`,
    `1. SINGLE-DOMAIN DEDICATED EVENT LEDGER: Generate event triggers STRICTLY for domainId="${domain.id}" (${domain.name}) covering scenarios (${domain.scenarios.map((s) => s.id).join(', ')}).`,
    `2. MOON TRANSITS ALWAYS INCLUDED AT PD LEVEL: Moon transits ([LUNAR], Tara Bala T1-T9, Chandra Bala, Chandrashtama, PAR Moon<->..., G1/G2/G3 Gates) ARE INCLUDED for each PD slice below.`,
    `3. FULL NATAL CAPABILITY PER PD LORD: Evaluate each PD lord across houses owned, Drishti, conjunctions, dispositors, and ${domain.vargas.join(', ')}.`,
    `4. BALANCED EVENT DENSITY ACROSS ALL ${pdsWithSlices.length} INCLUDED PDs: Emit 8-15 concrete dated EventTriggerEntry items FOR EACH of the ${pdsWithSlices.length} PDs (${pdsWithSlices.map((x) => `#${x.pdNode.index} ${x.pdNode.pdLord}`).join(', ')}) covering all applicable scenarios. Do NOT stop after the first PD (${pdsWithSlices[0]?.pdNode.pdLord || 'Saturn'}).`,
    `5. ZERO PII & EXACT PD INDEXING: Every trigger must include accurate pdIndex, pdLord, and dateWindow inside its PD span.`,
  ].join('\n');

  const pdSnapshots = pdsWithSlices
    .map(({ pdNode }) => {
      const pdBody = natalCore.bodies.find(
        (b) => b.body.toLowerCase() === pdNode.pdLord.toLowerCase()
      );
      return `- PD #${pdNode.index} ${pdNode.pdLord} (${pdNode.startDate}..${pdNode.endDate}, ${pdNode.days}d): ${
        pdBody
          ? `Sits ${pdBody.sign} (${pdBody.housesLabel}, ${pdBody.nakshatra} P${pdBody.pada}) | Owns:${pdBody.owns.join(',') || '-'} | AspectsL:${pdBody.aspectsL.join(',') || '-'} | Dignity:${pdBody.dignity}`
          : 'From Layer 1B'
      }`;
    })
    .join('\n');

  const pdTransitBlocks = pdsWithSlices
    .map(({ pdNode, pdTransitWithMoon }) =>
      [
        `--- PD #${pdNode.index}: ${mdLord} > ${adLord} > ${pdNode.pdLord} (${pdNode.startDate}..${pdNode.endDate}) ---`,
        pdTransitWithMoon.slice(0, perPdCharBudget),
      ].join('\n')
    )
    .join('\n\n');

  const sampleTriggers = pdsWithSlices.slice(0, 2).map(({ pdNode }) => ({
    triggerId: `PD${pdNode.index}-${domain.id.slice(0, 3).toUpperCase()}-001`,
    pdIndex: pdNode.index,
    pdLord: pdNode.pdLord,
    domainId: domain.id,
    scenarioId: domain.scenarios[0]?.id || 'S1.1',
    corridorId: `${mdLord.slice(0, 3).toUpperCase()}-${adLord.slice(0, 3).toUpperCase()}-${domain.id.slice(0, 3).toUpperCase()}`,
    dateWindow: `${pdNode.startDate}..${pdNode.endDate}`,
    primaryTrigger: 'GATE_G2 + PAR Moon<->Jupiter',
    lunarContext: 'Sampat T2 | CB:Fav',
    polarity: 'Supportive | Breakthrough | Mixed | Caution | Friction',
    eventDescription: `Concrete 2-line event trigger strictly for ${domain.name} during ${pdNode.pdLord} PD in this date window.`,
  }));

  const outputSchemaObj = {
    domainId: domain.id,
    pdsProcessed: pdsWithSlices.map(({ pdNode }) => ({
      pdIndex: pdNode.index,
      pdLord: pdNode.pdLord,
      pdSpan: `${pdNode.startDate}..${pdNode.endDate}`,
      pdCapabilitySummary: `2-line capability summary for ${pdNode.pdLord} PD in ${domain.name}.`,
    })),
    triggers: sampleTriggers,
  };

  const outputSchemaJson = JSON.stringify(outputSchemaObj, null, 2);

  const userPrompt = [
    `### TASK: GENERATE CONSOLIDATED DOMAIN EVENT LEDGER FOR "${domain.id}.json" (${pdsWithSlices.length} PDs)`,
    `Dasha Window: ${mdLord} MD > ${adLord} AD`,
    `Target Domain: ${domain.name} (${domain.id}) | Houses: ${domain.houses.join(', ')} | Vargas: ${domain.vargas.join(', ')} | Karakas: ${domain.karakas.join(', ')}`,
    ``,
    `### ALL SCENARIOS INSIDE THIS DOMAIN`,
    domain.scenarios.map((s) => `- ${s.id} (${s.label}): ${s.description}`).join('\n'),
    ``,
    `### INCLUDED PD SLICES & NATAL CAPABILITY`,
    pdSnapshots,
    ``,
    `### LAYER-3 AD CONTEXT FOR ${domain.id.toUpperCase()}`,
    JSON.stringify(
      {
        adChamber: adCache?.adChamber || `{{ADCHAMBER_${mdLord}_${adLord}}}`,
        macroTransitHighlights: adCache?.macroTransitHighlights || [],
        domainScenarios:
          adDomainScenarios.length > 0
            ? adDomainScenarios
            : `{{AD_CACHE_SCENARIOS_FOR_${domain.id.toUpperCase()}}}`,
      },
      null,
      2
    ),
    ``,
    `### NATAL BLUEPRINT SLICE (DOMAIN VARGAS: ${domainVargas.join(', ')})`,
    compactNatal,
    ``,
    `### AD MACRO TRANSITS (NO MOON — SLOW PLANETS CONTEXT)`,
    adMacroNoMoonSummary || 'See slow planet sections inside PD slices below.',
    ``,
    `### PD TRANSIT SLICES (FULL MOON INCLUDED PER PD)`,
    pdTransitBlocks,
    ``,
    `### REQUIRED JSON OUTPUT FORMAT (FOR ${domain.id}.json)`,
    outputSchemaJson,
  ].join('\n');

  return {
    systemInstruction,
    userPrompt,
    outputSchemaJson,
  };
}

export interface ParsedMonthWindow {
  label: string;
  startDate: string;
  endDate: string;
  yearMonthKeys: string[];
  monthNumber: number | null;
  isForwardLooking: boolean;
}

const MONTH_NAME_MAP: Record<string, number> = {
  january: 1,
  jan: 1,
  february: 2,
  feb: 2,
  march: 3,
  mar: 3,
  april: 4,
  apr: 4,
  may: 5,
  june: 6,
  jun: 6,
  july: 7,
  jul: 7,
  august: 8,
  aug: 8,
  september: 9,
  sept: 9,
  sep: 9,
  october: 10,
  oct: 10,
  november: 11,
  nov: 11,
  december: 12,
  dec: 12,
};

const MONTH_LABELS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function lastDayOfMonth(year: number, month1To12: number): string {
  const d = new Date(Date.UTC(year, month1To12, 0));
  const mm = String(month1To12).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

export function parseTargetMonthWindow(
  question: string,
  explicitMonth?: string
): ParsedMonthWindow | null {
  const isForwardLooking =
    /\b(when|after|next|upcoming|recover\w*|back|timeline|how soon|which month|from\b.*\bonward|until|till|later|future)\b/i.test(
      question
    );

  const combined = [explicitMonth?.trim(), question].filter(Boolean).join(' ');

  // 1. Explicit YYYY-MM or YYYY-MM..YYYY-MM
  const isoMatches = Array.from(combined.matchAll(/\b(20\d{2})-(0[1-9]|1[0-2])\b/g));
  if (isoMatches.length > 0) {
    const firstY = Number(isoMatches[0][1]);
    const firstM = Number(isoMatches[0][2]);
    const last = isoMatches[isoMatches.length - 1];
    const lastY = Number(last[1]);
    const lastM = Number(last[2]);
    const keys: string[] = [];
    let cy = firstY;
    let cm = firstM;
    while (cy < lastY || (cy === lastY && cm <= lastM)) {
      keys.push(`${cy}-${String(cm).padStart(2, '0')}`);
      cm++;
      if (cm > 12) {
        cm = 1;
        cy++;
      }
      if (keys.length >= 36) break;
    }
    return {
      label:
        keys.length === 1
          ? `${MONTH_LABELS[firstM - 1]} ${firstY} (${keys[0]})`
          : `${MONTH_LABELS[firstM - 1]} ${firstY} – ${MONTH_LABELS[lastM - 1]} ${lastY}`,
      startDate: `${firstY}-${String(firstM).padStart(2, '0')}-01`,
      endDate: lastDayOfMonth(lastY, lastM),
      yearMonthKeys: keys,
      monthNumber: keys.length === 1 ? firstM : null,
      isForwardLooking,
    };
  }

  // 2. Named Month + Year pairs (e.g. "August 2026", "Aug '26", "July to Oct 2026")
  const monthNamesPattern =
    '(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)';
  const monthYearRegex = new RegExp(
    `\\b${monthNamesPattern}\\b(?:[\\s,']+(20\\d{2}|\\d{2}))?`,
    'gi'
  );
  const foundMonthTokens: Array<{ month: number; year: number | null }> = [];
  let mMatch: RegExpExecArray | null;
  while ((mMatch = monthYearRegex.exec(combined)) !== null) {
    const mNum = MONTH_NAME_MAP[mMatch[1].toLowerCase()];
    let yNum: number | null = null;
    if (mMatch[2]) {
      yNum = mMatch[2].length === 2 ? 2000 + Number(mMatch[2]) : Number(mMatch[2]);
    }
    if (mNum) foundMonthTokens.push({ month: mNum, year: yNum });
  }

  const standaloneYears = Array.from(combined.matchAll(/\b(20\d{2})\b/g)).map((m) =>
    Number(m[1])
  );

  if (foundMonthTokens.length > 0) {
    // Backfill missing year on "July to Oct 2026" using the first explicit year
    const fallbackYear =
      foundMonthTokens.find((t) => t.year !== null)?.year ?? standaloneYears[0] ?? null;
    if (fallbackYear) {
      const normalized = foundMonthTokens.map((t) => ({
        month: t.month,
        year: t.year ?? fallbackYear,
      }));
      const sorted = [...normalized].sort(
        (a, b) => a.year * 12 + a.month - (b.year * 12 + b.month)
      );
      const first = sorted[0];
      const last = sorted[sorted.length - 1];
      const keys: string[] = [];
      let cy = first.year;
      let cm = first.month;
      while (cy < last.year || (cy === last.year && cm <= last.month)) {
        keys.push(`${cy}-${String(cm).padStart(2, '0')}`);
        cm++;
        if (cm > 12) {
          cm = 1;
          cy++;
        }
        if (keys.length >= 36) break;
      }
      return {
        label:
          keys.length === 1
            ? `${MONTH_LABELS[first.month - 1]} ${first.year} (${keys[0]})`
            : `${MONTH_LABELS[first.month - 1]} ${first.year} – ${MONTH_LABELS[last.month - 1]} ${last.year}`,
        startDate: `${first.year}-${String(first.month).padStart(2, '0')}-01`,
        endDate: lastDayOfMonth(last.year, last.month),
        yearMonthKeys: keys,
        monthNumber: keys.length === 1 ? first.month : null,
        isForwardLooking,
      };
    }

    // Month-only without year (e.g. "in August")
    const onlyMonth = foundMonthTokens[0].month;
    return {
      label: `${MONTH_LABELS[onlyMonth - 1]} (Any Year in Ledgers)`,
      startDate: '',
      endDate: '',
      yearMonthKeys: [],
      monthNumber: onlyMonth,
      isForwardLooking,
    };
  }

  // 3. Year-only (e.g. "in 2027")
  if (standaloneYears.length > 0) {
    const minY = Math.min(...standaloneYears);
    const maxY = Math.max(...standaloneYears);
    const keys: string[] = [];
    for (let y = minY; y <= maxY && keys.length < 36; y++) {
      for (let m = 1; m <= 12; m++) {
        keys.push(`${y}-${String(m).padStart(2, '0')}`);
      }
    }
    return {
      label: minY === maxY ? `Year ${minY}` : `Years ${minY}–${maxY}`,
      startDate: `${minY}-01-01`,
      endDate: `${maxY}-12-31`,
      yearMonthKeys: keys,
      monthNumber: null,
      isForwardLooking,
    };
  }

  return null;
}

export function inferRelevantDomains(question: string): DomainId[] {
  const q = question.toLowerCase();
  const matched: DomainId[] = [];
  if (
    /\b(job|career|resign\w*|laid|layoff|promot\w*|boss|work\w*|business|company|interview\w*|offer\w*|retire\w*|office|switch\w*|startup|freelance|client\w*|transfer\w*|employ\w*|unemploy\w*)\b/.test(
      q
    )
  ) {
    matched.push('career');
  }
  if (
    /\b(money|salary|wealth|finance|financial|debt|loan\w*|invest\w*|stock\w*|trad\w*|profit\w*|loss\w*|income|bonus|cash|saving\w*|tax\w*|bank|asset\w*|hike|pay)\b/.test(
      q
    )
  ) {
    matched.push('finance');
  }
  if (
    /\b(marri\w*|spouse|wife|husband|partner\w*|love|romance|romantic|affair\w*|divorce\w*|separat\w*|relationship\w*|wedding|dating|engag\w*|matchmaking)\b/.test(
      q
    )
  ) {
    matched.push('relationships');
  }
  if (
    /\b(family|parent\w*|mother|father|child\w*|son|daughter|baby|pregnan\w*|sibling\w*|brother|sister|in-law\w*)\b/.test(
      q
    )
  ) {
    matched.push('family');
  }
  if (
    /\b(house|home|property|land|flat|apartment|car|vehicle\w*|court|legal|case|lawsuit\w*|dispute\w*|accident\w*|contract\w*|rent\w*)\b/.test(
      q
    )
  ) {
    matched.push('property_legal');
  }
  if (
    /\b(study|stud\w*|exam\w*|degree|college|university|visa|abroad|foreign|travel\w*|relocat\w*|immigra\w*|mentor\w*|spirit\w*|course\w*|certif\w*)\b/.test(
      q
    )
  ) {
    matched.push('education_growth');
  }
  if (
    /\b(health|sick\w*|ill|illness|hospital\w*|surgery|stress\w*|sleep|mental|disease\w*|recover\w*|doctor|pain|injur\w*|anxiet\w*|fitness)\b/.test(
      q
    )
  ) {
    matched.push('health');
  }

  if (matched.length > 0) return matched;

  // General overview questions ("how is August 2026 for me?", "what happens in 2027?") route across all 7
  if (
    /\b(overall|month|year|summary|happen\w*|forecast|prediction|general|everything|life|anything)\b/.test(
      q
    )
  ) {
    return LIFELINE_DOMAINS.map((d) => d.id);
  }
  return ['career'];
}

function parseTriggerDateBounds(dateWindow: string): { start: string; end: string } | null {
  const fullDates = dateWindow.match(/\d{4}-\d{2}-\d{2}/g);
  if (fullDates && fullDates.length > 0) {
    const sorted = [...fullDates].sort();
    return { start: sorted[0], end: sorted[sorted.length - 1] };
  }
  const ym = dateWindow.match(/\b(20\d{2})-(0[1-9]|1[0-2])\b/);
  if (ym) {
    return {
      start: `${ym[1]}-${ym[2]}-01`,
      end: lastDayOfMonth(Number(ym[1]), Number(ym[2])),
    };
  }
  return null;
}

export function triggerMatchesMonthWindow(
  dateWindow: string,
  monthWindow: ParsedMonthWindow
): boolean {
  const bounds = parseTriggerDateBounds(dateWindow);
  if (!bounds) return false;
  if (monthWindow.startDate && monthWindow.endDate) {
    return bounds.end >= monthWindow.startDate && bounds.start <= monthWindow.endDate;
  }
  if (monthWindow.monthNumber !== null) {
    const mm = `-${String(monthWindow.monthNumber).padStart(2, '0')}-`;
    const ymSuffix = `-${String(monthWindow.monthNumber).padStart(2, '0')}`;
    return dateWindow.includes(mm) || dateWindow.endsWith(ymSuffix);
  }
  return false;
}

export function selectTriggersForQa(params: {
  triggers: EventTriggerEntry[];
  question: string;
  monthWindow: ParsedMonthWindow | null;
  maxCount: number;
}): {
  selected: EventTriggerEntry[];
  monthMatchedCount: number;
  monthCoverageNote: string | null;
} {
  const { triggers, question, monthWindow, maxCount } = params;
  const qTokens = question
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4);

  const scored = triggers.map((tr, idx) => {
    let score = 0;
    const monthMatch = monthWindow ? triggerMatchesMonthWindow(tr.dateWindow, monthWindow) : false;
    if (monthMatch) score += 100;

    if (monthWindow?.isForwardLooking && monthWindow.startDate) {
      const bounds = parseTriggerDateBounds(tr.dateWindow);
      if (bounds && bounds.end >= monthWindow.startDate) {
        score += 40;
      }
    }

    const haystack =
      `${tr.eventDescription} ${tr.primaryTrigger} ${tr.scenarioId} ${tr.polarity}`.toLowerCase();
    for (const tok of qTokens) {
      if (haystack.includes(tok)) score += 8;
    }
    if (tr.polarity === 'Breakthrough') score += 5;
    else if (tr.polarity === 'Supportive') score += 3;
    else if (tr.polarity === 'Friction' || tr.polarity === 'Caution') score += 2;

    return { tr, idx, score, monthMatch };
  });

  const monthMatchedCount = scored.filter((s) => s.monthMatch).length;
  let monthCoverageNote: string | null = null;
  if (monthWindow && monthMatchedCount === 0) {
    monthCoverageNote = `No triggers inside the loaded ledger(s) directly overlap ${monthWindow.label}. Check whether that month's PD has been generated yet, or rely on surrounding PDs below.`;
  }

  let selected: EventTriggerEntry[];
  if (scored.length <= maxCount) {
    selected = scored.map((s) => s.tr);
  } else {
    const chosen = [...scored]
      .sort((a, b) => b.score - a.score || a.idx - b.idx)
      .slice(0, maxCount)
      .sort((a, b) => a.idx - b.idx);
    selected = chosen.map((s) => s.tr);
  }

  return { selected, monthMatchedCount, monthCoverageNote };
}

export function buildRuntimeQaPrompt(params: {
  question: string;
  profileCode: string;
  modelProfileLabel: string;
  adCache: AdCacheArtifact | null;
  domainLedgers: PdDomainLedgerArtifact[];
  triggersToScan: EventTriggerEntry[];
  monthWindow?: ParsedMonthWindow | null;
  monthMatchedCount?: number;
  monthCoverageNote?: string | null;
  targetMode?: 'local' | 'public';
}): { systemInstruction: string; userPrompt: string; outputSchemaJson: string } {
  const {
    question,
    profileCode,
    modelProfileLabel,
    adCache,
    domainLedgers,
    triggersToScan,
    monthWindow = null,
    monthMatchedCount = 0,
    monthCoverageNote = null,
    targetMode = 'local',
  } = params;

  const domainIds = Array.from(new Set(domainLedgers.map((l) => l.domainId)));
  const isHybridMultiDomain = domainIds.length > 1;
  const fileNames = domainLedgers.map((l) => `${l.mdLord}>${l.adLord}/${l.fileName}`);
  const uniqueWindows = Array.from(
    new Set(domainLedgers.map((l) => `${l.mdLord} MD > ${l.adLord} AD (${l.adSpan})`))
  );
  const allPdsCovered = domainLedgers.flatMap((l) =>
    l.pdsProcessed.map((p) => `#${p.pdIndex} ${p.pdLord} (${p.pdSpan})`)
  );
  const uniquePds = Array.from(new Set(allPdsCovered));

  const systemInstruction = [
    `You are the Lifeline Event-Ledger Decision Engine (calibrated for BOTH local Private LLMs / Ollama and Public LLMs).`,
    `CORE OBJECTIVE: The user asks plain-English life questions (often naming only a month or timeframe) WITHOUT specifying MD, AD, or PD names. Read the ENTIRE routed JSON domain ledger file(s) from start to finish and deliver a clean Verdict Summary, ranked Options sorted by Likelihood (High first, then Moderate, then Low/Caution) with practical Summary on the left and Timeline dates on the right, and numbered Events & Breakthroughs at the end.`,
    `STRICT RESOLUTION RULES:`,
    `1. FULL-FILE EXHAUSTIVE ANALYSIS: Analyze EVERY trigger and every PD capability summary across the ENTIRE routed JSON ledger file(s) below — never sample, skip late triggers, or stop after the first hit.`,
    `2. STRICT LIKELIHOOD ORDERING (HIGH FIRST, THEN MODERATE, THEN LOW): Sort "possibilitiesAndHow" strictly by likelihood descending: put ALL "High" likelihood options first, followed by "Moderate" likelihood options, followed by "Low" or "Conditional / Caution" options. Label them sequentially ("First Option", "Second Option", "Third Option", ...).`,
    `3. NO ASTROLOGY JARGON IN VERDICT SUMMARY OR POSSIBILITIES (CRITICAL): Inside "verdictSummary" and every field of "possibilitiesAndHow" ("possibility", "howItWillHappen", "keyWindows", "timelineMilestones"), DO NOT mention planet names (Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, Rahu, Ketu), zodiac signs (Aries, Taurus, Gemini, Cancer, Leo, Virgo, Libra, Scorpio, Sagittarius, Capricorn, Aquarius, Pisces), houses (L1-L12, 10th house), nakshatras, Tara Bala, Chandra Bala, GATE/PAR codes, corridor IDs, or MD/AD/PD lord names. Write strictly in clean, practical, real-world human English focusing ONLY on what happens, how it unfolds in daily life, and exact calendar dates ("2026-08-14..2026-08-21").`,
    `4. CHRONOLOGICAL TIMELINE MILESTONES PER OPTION: For each option, populate "keyWindows" (exact date windows only, no planet names) and "timelineMilestones" (chronological array of { dateWindow, phaseNote }) using real-world phase descriptions.`,
    `5. NUMBERED BREAKTHROUGHS & KEY EVENTS AT THE END: Put the 12–25 most decisive breakthrough, turning-point, and caution windows inside "recommendedWindows" in chronological order (keep each "meaning" to 1–2 crisp sentences so JSON remains compact and never truncates), numbered 1..N ("eventNumber"), with accurate "polarity" ("Breakthrough" | "Supportive" | "Mixed" | "Caution" | "Friction"), exact "dateWindow", plain-English "meaning", and source "trigger"/"corridorId"/"pdLabel" metadata.`,
    `6. MONTH-FIRST RESOLUTION:${
      monthWindow
        ? ` The user asked about ${monthWindow.label}. First evaluate triggers overlapping ${monthWindow.label}${
            monthWindow.isForwardLooking
              ? ', then scan forward chronologically across the full remaining ledger for recovery, pivot, or follow-up windows'
              : ', while still situating them against surrounding opportunities and risks across the full file'
          }.`
        : ' Scan all chronological PDs in the full routed JSON ledger to uncover every strong window, turning point, and caution period.'
    }`,
    `7. SINGLE-SOURCE GROUNDING: Cite ONLY exact dateWindow, pdLord, corridorId, polarity, and primaryTrigger values present in the JSON triggers below. Never invent dates or events outside the JSON.`,
    `8. HONEST INFEASIBILITY CHECK: If the full JSON ledger does not contain supporting triggers for the user's goal in the requested month/window, set supportedInAd=false, state clearly in plain English why that window does not support it, and articulate the realistic alternatives the file actually supports.`,
    `9. SCENARIO CLARITY: Map matching scenarioId values (e.g. S1.1 vs S1.2 or S3.1 vs S3.2) without assuming personal marital/employment status unless stated.`,
    ...(isHybridMultiDomain
      ? [
          `10. HYBRID MULTI-DOMAIN CORRELATION (${domainIds.join(' + ').toUpperCase()}): Multiple domain ledger files are combined chronologically below. Actively compare and correlate overlapping date windows across ${domainIds.join(', ')} — explain how momentum or friction in one domain enables, offsets, or pressures the others (e.g., job offer timing vs. income cashflow, or workload vs. health recovery), and surface converged multi-domain dates clearly in both Verdict Summary and Options.`,
          `11. STRICT JSON OUTPUT ONLY: Output ONE raw valid JSON object matching the schema. No markdown fences, no commentary outside JSON.`,
        ]
      : [
          `10. STRICT JSON OUTPUT ONLY: Output ONE raw valid JSON object matching the schema. No markdown fences, no commentary outside JSON.`,
        ]),
  ].join('\n');

  const matchingScenarios = (adCache?.domains || [])
    .filter((d) => domainIds.includes(d.domainId))
    .map((d) => ({
      domainId: d.domainId,
      scenarios: d.scenarios,
    }));

  const pdSummaries = domainLedgers.flatMap((l) =>
    l.pdsProcessed.map((p) => ({
      domainId: l.domainId,
      pd: `#${p.pdIndex} ${p.pdLord}`,
      pdSpan: p.pdSpan,
      triggerCount: p.triggerCount,
      pdCapabilitySummary: p.pdCapabilitySummary,
    }))
  );

  // Full-file compact JSON trigger rows (every trigger from the routed ledger file(s) is preserved)
  const compactTriggers = triggersToScan.map((t) => ({
    id: t.triggerId,
    pd: `#${t.pdIndex} ${t.pdLord}`,
    dom: t.domainId,
    sc: t.scenarioId,
    corridor: t.corridorId,
    dates: t.dateWindow,
    hit: t.primaryTrigger,
    moon: t.lunarContext,
    pol: t.polarity,
    desc: t.eventDescription,
    ...(monthWindow && triggerMatchesMonthWindow(t.dateWindow, monthWindow)
      ? { inTargetMonth: true }
      : {}),
  }));

  const schemaExample = {
    verdictSummary:
      'Clean 2-3 sentence plain-English summary stating the overall answer, the main timing window, and how the primary and secondary paths compare—with zero planet or sign names.',
    supportedInAd: true,
    matchedDomainIds: domainIds,
    matchedScenarioIds: ['S1.1', 'S1.2'],
    possibilitiesAndHow: [
      {
        optionRank: 1,
        optionLabel: 'First Option',
        possibility: 'Direct full-time job offer through active interview momentum',
        scenarioId: 'S1.1',
        likelihood: 'High',
        howItWillHappen:
          'Plain-English 2-4 sentence summary of how this path unfolds in real life—from initial recruiter outreach and interview shortlisting to final negotiation and written offer confirmation—with zero astrology jargon.',
        keyWindows: '2026-08-14..2026-08-21 · 2026-09-02..2026-09-10',
        timelineMilestones: [
          {
            dateWindow: '2026-08-14..2026-08-21',
            phaseNote: 'Initial interview callbacks and shortlist momentum',
          },
          {
            dateWindow: '2026-09-02..2026-09-10',
            phaseNote: 'Final decision and written offer alignment',
          },
        ],
      },
      {
        optionRank: 2,
        optionLabel: 'Second Option',
        possibility: 'Interim consulting or contract engagement before a permanent switch',
        scenarioId: 'S1.4 / S1.2',
        likelihood: 'Moderate',
        howItWillHappen:
          'Plain-English 2-4 sentence summary of this secondary path, explaining what kind of transitional role opens up and how it bridges into longer-term stability.',
        keyWindows: '2026-10-05..2026-10-18',
        timelineMilestones: [
          {
            dateWindow: '2026-10-05..2026-10-18',
            phaseNote: 'Short-term advisory or transitional assignment opens',
          },
        ],
      },
      {
        optionRank: 3,
        optionLabel: 'Third Option',
        possibility: 'Delayed closure if compensation or contract terms stall',
        scenarioId: 'S1.1',
        likelihood: 'Low',
        howItWillHappen:
          'Plain-English 2-3 sentence summary of the lower-likelihood delay scenario and how pacing negotiations resolves it.',
        keyWindows: '2026-11-12..2026-11-24',
        timelineMilestones: [
          {
            dateWindow: '2026-11-12..2026-11-24',
            phaseNote: 'Negotiation slowdown requiring patience before signing',
          },
        ],
      },
    ],
    recommendedWindows: [
      {
        eventNumber: 1,
        dateWindow: '2026-08-14..2026-08-21',
        polarity: 'Breakthrough',
        meaning:
          'Plain-English description of what happens in this breakthrough window and the concrete action or shift it brings.',
        pdLabel: 'PD #56 Mercury (2026-08-02..2027-01-13)',
        corridorId: 'VEN-SAT-CAR-S1.1',
        trigger: 'GATE_G1 + PAR Moon<->Jupiter',
      },
    ],
    caveatsAndScenarios:
      'Key caution windows, low-support scenarios, and practical considerations across the full ledger.',
  };

  const userPromptParts = [
    `### USER QUESTION`,
    `"${question}"`,
    ``,
    `### AUTO-ROUTED CONTEXT (PROFILE: ${profileCode} | CACHE: ${modelProfileLabel} | ENGINE MODE: ${targetMode.toUpperCase()} | ${isHybridMultiDomain ? `HYBRID ${domainIds.length}-DOMAIN CORRELATION` : 'FULL-FILE ANALYSIS'})`,
    `${isHybridMultiDomain ? 'Hybrid Combined Domains' : 'Target Domain'}: ${domainIds.join(' + ')}`,
    `Routed Ledger File(s): ${fileNames.join(', ')}`,
    `Resolved Dasha Window(s): ${uniqueWindows.join(' ; ')}`,
    `Requested Month / Timeframe: ${monthWindow ? `${monthWindow.label} (${monthMatchedCount} direct trigger match(es))` : 'Open across full loaded ledger(s)'}`,
    `PDs Available in Loaded JSON: ${uniquePds.join(' | ')}`,
  ];

  if (monthCoverageNote) {
    userPromptParts.push(`COVERAGE WARNING: ${monthCoverageNote}`);
  }

  if (adCache || pdSummaries.length > 0) {
    userPromptParts.push(
      ``,
      `### AD CHAMBER, SCENARIO BASELINES & PD CAPABILITY SUMMARIES`,
      JSON.stringify(
        {
          ...(adCache
            ? {
                adChamber: adCache.adChamber,
                macroTransitHighlights: adCache.macroTransitHighlights,
                matchingDomainScenarios: matchingScenarios,
              }
            : {}),
          pdSummaries,
        },
        null,
        2
      )
    );
  }

  userPromptParts.push(
    ``,
    `### FULL JSON EVENT-TRIGGER LEDGER (ALL ${compactTriggers.length} TRIGGERS IN ROUTED FILE(S))`,
    JSON.stringify(compactTriggers),
    ``,
    `### REQUIRED JSON OUTPUT FORMAT (RETURN ONLY THIS JSON OBJECT)`,
    JSON.stringify(schemaExample, null, 2)
  );

  const outputSchemaJson = JSON.stringify(schemaExample, null, 2);

  return {
    systemInstruction,
    userPrompt: userPromptParts.join('\n'),
    outputSchemaJson,
  };
}

export function buildAllPromptBlueprints(params: {
  natalCore: NatalCoreArtifact;
  houseStrength: HouseStrengthAndStarsArtifact;
  balas: AshtakavargaAndBalasArtifact;
  dashaTree: DashaMasterTreeArtifact;
  vargas: VargasCatalogArtifact;
  ageBracket: AgeBracket;
  mdLord: string;
  adLord: string;
  pdLord: string;
  customAdPrompt?: string;
}): PromptBlueprintPreview[] {
  const {
    natalCore,
    houseStrength,
    balas,
    dashaTree,
    vargas,
    ageBracket,
    mdLord,
    adLord,
    pdLord,
    customAdPrompt,
  } = params;

  const targetMd =
    dashaTree.mahadashas.find((m) => m.mdLord.toLowerCase() === mdLord.toLowerCase()) ||
    dashaTree.mahadashas[0];
  const targetAd =
    targetMd?.ads.find((a) => a.adLord.toLowerCase() === adLord.toLowerCase()) || targetMd?.ads[0];
  const targetPd =
    targetAd?.pds.find((p) => p.pdLord.toLowerCase() === pdLord.toLowerCase()) ||
    targetAd?.pds[0] || {
      index: 1,
      mdLord: targetMd?.mdLord || mdLord,
      adLord: targetAd?.adLord || adLord,
      pdLord,
      startDate: '2026-08-02',
      endDate: '2027-01-13',
      days: 164,
    };

  const mdBuilt = buildMdGenerationPrompt({
    natalCore,
    houseStrength,
    balas,
    dashaTree,
    vargas,
    mdLord: targetMd?.mdLord || mdLord,
    ageBracket,
  });

  const adBuilt = buildAdGenerationPrompt({
    natalCore,
    houseStrength,
    balas,
    dashaTree,
    vargas,
    mdLord: targetMd?.mdLord || mdLord,
    adLord: targetAd?.adLord || adLord,
    ageBracket,
    mdCache: null,
    customPrompt: customAdPrompt,
    noMoonMacroTransit:
      '{{AD_MACRO_TRANSITS_NO_MOON_STREAM — Moon [LUNAR], PAR Moon<->..., MoonSit & MoonStar stripped}}',
  });

  const sampleDomain = LIFELINE_DOMAINS[0];
  const pdBuilt = buildPdLedgerPrompt({
    natalCore,
    houseStrength,
    balas,
    vargas,
    mdLord: targetMd?.mdLord || mdLord,
    adLord: targetAd?.adLord || adLord,
    pdNode: targetPd,
    domain: sampleDomain,
    adCache: null,
    adMacroNoMoonSummary: '{{AD_MACRO_TRANSITS_NO_MOON_HIGHLIGHTS}}',
    pdTransitWithMoon:
      '{{PD_MICRO_TRANSIT_SLICE_WITH_FULL_MOON — [LUNAR], PAR Moon<->..., ADCHAMBER + G1/G2/G3 Gates, [TRIGGER WINDOWS], SD transitions}}',
  });

  const sampleDomainLedger: PdDomainLedgerArtifact = {
    layer: 'LAYER_4_5_DOMAIN_LEDGER',
    modelProfile: 'gemini',
    modelUsed: 'gemini-4-hydrogen',
    profileCode: natalCore.profileCode,
    mdLord: targetMd?.mdLord || mdLord,
    adLord: targetAd?.adLord || adLord,
    adSpan: `${targetAd?.startDate || ''}..${targetAd?.endDate || ''}`,
    domainId: 'career',
    domainName: 'Career & Authority',
    fileName: 'career.json',
    bytes: 18400,
    generatedAt: new Date().toISOString(),
    pdsProcessed: (targetAd?.pds || []).map((p) => ({
      pdIndex: p.index,
      pdLord: p.pdLord,
      pdSpan: `${p.startDate}..${p.endDate}`,
      triggerCount: 25,
      pdCapabilitySummary: `Natal capability & Gates for ${p.pdLord}`,
    })),
    totalTriggers: 150,
    triggers: [
      {
        triggerId: 'PD2-CAR-001',
        pdIndex: 2,
        pdLord: targetPd.pdLord,
        domainId: 'career',
        scenarioId: 'S1.1',
        corridorId: 'VEN-SAT-CAR-S1.1',
        dateWindow: `${targetPd.startDate}..${targetPd.endDate}`,
        primaryTrigger: 'GATE_G2 + PAR Moon<->Jupiter',
        lunarContext: 'Sampat T2 | CB:Fav',
        polarity: 'Breakthrough',
        eventDescription:
          '{{READS_STANDALONE_CAREER_JSON_LEDGER_FILE_NOT_A_GIANT_7_DOMAIN_BLOB}}',
      },
    ],
  };

  const qaBuilt = buildRuntimeQaPrompt({
    question:
      'I resigned from my job during this PD/AD. What is the timeline when I will get a new job back, or does this AD not support it?',
    profileCode: natalCore.profileCode,
    modelProfileLabel: 'Logged-In Session Profile (Gemini or Anthropic Claude)',
    adCache: null,
    domainLedgers: [sampleDomainLedger],
    triggersToScan: sampleDomainLedger.triggers,
  });

  const totalScenarios = LIFELINE_DOMAINS.reduce((acc, d) => acc + d.scenarios.length, 0);
  const makeMetrics = (
    sys: string,
    usr: string,
    transitIncluded: boolean,
    moonIncluded: boolean
  ) => {
    const totalCharacters = sys.length + usr.length;
    return {
      totalCharacters,
      estimatedTokens: Math.ceil(totalCharacters / 4),
      domainCount: LIFELINE_DOMAINS.length,
      scenarioCount: totalScenarios,
      transitIncluded,
      moonIncluded,
      piiIncluded: false as const,
    };
  };

  return [
    {
      layer: 'MD',
      title: '01. Mahadasha (MD) Cache Prompt',
      subtitle: 'One-time natal + age-bracket promise matrix across all 7 domains & 27 scenarios.',
      transitPolicy: 'ZERO TRANSITS / NO MOON — Pure Natal Blueprint + Age Bracket Calibration',
      targetWindowLabel: `${targetMd?.mdLord || mdLord} MD (${targetMd?.startDate || ''}..${targetMd?.endDate || ''})`,
      systemInstruction: mdBuilt.systemInstruction,
      userPrompt: mdBuilt.userPrompt,
      outputSchemaJson: mdBuilt.outputSchemaJson,
      metrics: makeMetrics(mdBuilt.systemInstruction, mdBuilt.userPrompt, false, false),
    },
    {
      layer: 'AD',
      title: '02. Antardasha (AD) Cache Prompt',
      subtitle: 'One-time AD unfolding & ADCHAMBER correlated against Moon-stripped AD macro transits.',
      transitPolicy: 'NO MOON TRANSITS — Slow/Fast Macro Transits Only (Fits 3.5-Yr AD Window)',
      targetWindowLabel: `${targetMd?.mdLord || mdLord} > ${targetAd?.adLord || adLord} (${targetAd?.startDate || ''}..${targetAd?.endDate || ''})`,
      systemInstruction: adBuilt.systemInstruction,
      userPrompt: adBuilt.userPrompt,
      outputSchemaJson: adBuilt.outputSchemaJson,
      metrics: makeMetrics(adBuilt.systemInstruction, adBuilt.userPrompt, true, false),
    },
    {
      layer: 'PD',
      title: '03. Per-Domain PD Event Ledger Prompt',
      subtitle: 'PD Cache includes Moon transits and emits 7 standalone Event Ledger files (career.json, relationships.json, etc.).',
      transitPolicy: 'FULL MOON INCLUDED — Moon + Non-Moon Triggers Across All PDs',
      targetWindowLabel: `${sampleDomain.id}.json (${targetMd?.mdLord || mdLord} > ${targetAd?.adLord || adLord} > ${targetPd.pdLord})`,
      systemInstruction: pdBuilt.systemInstruction,
      userPrompt: pdBuilt.userPrompt,
      outputSchemaJson: pdBuilt.outputSchemaJson,
      metrics: makeMetrics(pdBuilt.systemInstruction, pdBuilt.userPrompt, true, true),
    },
    {
      layer: 'QA',
      title: '04. Downstream Runtime Q&A Prompt',
      subtitle: 'Reads ONLY the matched domain ledger JSON file so Private & Public LLMs reason cleanly.',
      transitPolicy: 'SINGLE-DOMAIN LEDGER Q&A — Small Focused JSON Read Across All PDs',
      targetWindowLabel: `AD Domain Ledger Q&A (${targetMd?.mdLord || mdLord} > ${targetAd?.adLord || adLord})`,
      systemInstruction: qaBuilt.systemInstruction,
      userPrompt: qaBuilt.userPrompt,
      outputSchemaJson: qaBuilt.outputSchemaJson,
      metrics: makeMetrics(qaBuilt.systemInstruction, qaBuilt.userPrompt, true, true),
    },
  ];
}
