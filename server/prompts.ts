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

export function inferRelevantDomains(question: string): DomainId[] {
  const q = question.toLowerCase();
  const matched: DomainId[] = [];
  if (
    /\b(job|career|resign\w*|laid|layoff|promot\w*|boss|work\w*|business|company|interview\w*|offer\w*|retire\w*|office)\b/.test(
      q
    )
  ) {
    matched.push('career');
  }
  if (
    /\b(money|salary|wealth|finance|financial|debt|loan\w*|invest\w*|stock\w*|profit\w*|loss\w*|income|bonus|cash)\b/.test(
      q
    )
  ) {
    matched.push('finance');
  }
  if (
    /\b(marri\w*|spouse|wife|husband|partner\w*|love|romance|romantic|affair\w*|divorce\w*|separat\w*|relationship\w*|wedding|dating)\b/.test(
      q
    )
  ) {
    matched.push('relationships');
  }
  if (/\b(family|parent\w*|mother|father|child\w*|son|daughter|baby|home|sibling\w*)\b/.test(q)) {
    matched.push('family');
  }
  if (
    /\b(house|property|land|flat|car|vehicle\w*|court|legal|case|lawsuit\w*|dispute\w*|accident\w*)\b/.test(
      q
    )
  ) {
    matched.push('property_legal');
  }
  if (
    /\b(study|stud\w*|exam\w*|degree|college|visa|abroad|foreign|travel\w*|relocat\w*|mentor\w*|spirit\w*)\b/.test(
      q
    )
  ) {
    matched.push('education_growth');
  }
  if (/\b(health|sick\w*|ill|illness|hospital\w*|surgery|stress\w*|sleep|mental|disease\w*|recover\w*)\b/.test(q)) {
    matched.push('health');
  }
  return matched.length > 0 ? matched : ['career'];
}

export function buildRuntimeQaPrompt(params: {
  question: string;
  profileCode: string;
  modelProfileLabel: string;
  adCache: AdCacheArtifact | null;
  domainLedgers: PdDomainLedgerArtifact[];
  triggersToScan: EventTriggerEntry[];
}): { systemInstruction: string; userPrompt: string; outputSchemaJson: string } {
  const {
    question,
    profileCode,
    modelProfileLabel,
    adCache,
    domainLedgers,
    triggersToScan,
  } = params;

  const firstLedger = domainLedgers[0];
  const domainIds = domainLedgers.map((l) => l.domainId);
  const fileNames = domainLedgers.map((l) => l.fileName);

  const systemInstruction = [
    `You are the Lifeline Downstream Runtime Q&A Engine (optimized for small Private LLMs and Public LLMs alike).`,
    `STRICT GROUNDING RULES:`,
    `1. PER-DOMAIN LEDGER ARCHITECTURE: To keep context crisp and accurate, you are reading ONLY the target domain ledger file(s): ${fileNames.join(', ')}. Never hallucinate dates outside these triggers.`,
    `2. MULTI-PD CONTINUITY ACROSS THE ENTIRE AD: The domain ledger spans ALL PDs inside ${firstLedger?.mdLord || 'MD'} MD > ${firstLedger?.adLord || 'AD'} AD (${firstLedger?.adSpan || ''}). If the user describes an event in one PD (e.g., "I resigned my job—when will I get a new job back?"), scan EVERY PD in this domain ledger for recovery windows.`,
    `3. HONEST INFEASIBILITY CHECK: If the domain ledger and AD scenarios do NOT support the user's desired outcome inside this AD window, state honestly and clearly that this AD does not show a supporting window.`,
    `4. SCENARIO-AWARE CLARITY: Distinguish matching Scenario IDs clearly when personal status is unspecified.`,
  ].join('\n');

  const matchingScenarios = (adCache?.domains || [])
    .filter((d) => domainIds.includes(d.domainId))
    .map((d) => ({
      domainId: d.domainId,
      scenarios: d.scenarios,
    }));

  const userPrompt = [
    `### USER QUESTION`,
    `"${question}"`,
    ``,
    `### ACTIVE PROFILE & DOMAIN LEDGER FILES READ`,
    `Profile: ${profileCode} | Source Cache Profile: ${modelProfileLabel}`,
    `Ledger Files Read: ${fileNames.join(', ')}`,
    `Active AD Window: ${firstLedger?.mdLord || ''} MD > ${firstLedger?.adLord || ''} AD (${firstLedger?.adSpan || ''})`,
    `PDs Covered in Ledger: ${(firstLedger?.pdsProcessed || [])
      .map((p) => `#${p.pdIndex} ${p.pdLord} (${p.pdSpan})`)
      .join(' | ')}`,
    ``,
    `### AD CHAMBER & DOMAIN SCENARIO PROMISES`,
    JSON.stringify(
      {
        adChamber: adCache?.adChamber || null,
        macroTransitHighlights: adCache?.macroTransitHighlights || [],
        matchingDomainScenarios: matchingScenarios,
      },
      null,
      2
    ),
    ``,
    `### PER-DOMAIN EVENT-TRIGGER LEDGER (${triggersToScan.length} TRIGGERS IN ${fileNames.join(' + ')})`,
    JSON.stringify(triggersToScan, null, 2),
    ``,
    `### REQUIRED JSON RESPONSE SCHEMA`,
    JSON.stringify(
      {
        verdictSummary:
          'Direct 2-3 sentence answer stating clear timeline windows or honest non-support.',
        supportedInAd: true,
        matchedDomainIds: domainIds,
        matchedScenarioIds: ['S1.1'],
        recommendedWindows: [
          {
            pdLabel: 'PD #4 Venus (2027-03-21..2027-09-30)',
            dateWindow: '2027-04-12..2027-04-19',
            corridorId: 'VEN-SAT-CAR-S1.1',
            trigger: 'GATE_G1 + PAR Moon<->Jupiter',
            meaning: 'Why this window supports or cautions the user question.',
          },
        ],
        caveatsAndScenarios:
          'How different personal scenarios or friction windows in this AD affect the outcome.',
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
        verdictSummary: 'string',
        supportedInAd: 'boolean',
        matchedDomainIds: domainIds,
        matchedScenarioIds: ['S1.1'],
        recommendedWindows: [
          {
            pdLabel: 'string',
            dateWindow: 'YYYY-MM-DD..YYYY-MM-DD',
            corridorId: 'string',
            trigger: 'string',
            meaning: 'string',
          },
        ],
        caveatsAndScenarios: 'string',
      },
      null,
      2
    ),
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
