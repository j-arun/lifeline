import {
  LIFELINE_DOMAINS,
  type AdCacheArtifact,
  type AgeBracket,
  type AshtakavargaAndBalasArtifact,
  type DashaMasterTreeArtifact,
  type DomainId,
  type EventTriggerEntry,
  type HouseStrengthAndStarsArtifact,
  type MdCacheArtifact,
  type NatalCoreArtifact,
  type PdLedgerArtifact,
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
  noMoonMacroTransit?: string;
}): { systemInstruction: string; userPrompt: string; outputSchemaJson: string } {
  const { natalCore, houseStrength, balas, dashaTree, vargas, mdLord, ageBracket, noMoonMacroTransit } =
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
    `1. NATAL-FIRST / NO MOON TRANSITS: Base the MD baseline strictly on static Natal Blueprint + Vimshottari MD Lordship/Placement/Drishti/Dispositor/Vargas/Strength. ${
      noMoonMacroTransit
        ? 'An optional Moon-stripped macro slow-planet overlay is included solely for broad thematic seasoning—NEVER inject Moon transits.'
        : 'Do NOT invent or assume Gochara transits.'
    }`,
    `2. ZERO PII: Never mention or infer name, exact date of birth, city, or personal identity.`,
    `3. AGE BRACKET CALIBRATION: Calibrate likelihood, life-stage plausibility, and scenario weighting to the Age Bracket ${ageBracket.from}–${ageBracket.to} years provided for this MD Cache, while still populating EVERY scenario branch cleanly because private status is unknown.`,
    `4. EXHAUSTIVE 7-DOMAIN / 27-SCENARIO COVERAGE: Return valid JSON containing ALL 7 domains and ALL ${totalScenarios} Scenario IDs (S1.1 through S7.4). Never skip a scenario even if dormant—explicitly label dormant branches.`,
    `5. STABLE CORRIDOR IDS: Format Corridor_IDs as <MD3>-<DOMAIN3>-<SCENARIO_ID>-C1 (e.g., VEN-REL-S3.4-C1).`,
  ].join('\n');

  const userPromptParts = [
    `### TASK: GENERATE LAYER-2 MAHADASHA (MD) CACHE`,
    `Target Mahadasha: ${targetMd?.mdLord || mdLord} MD (${targetMd?.startDate || ''}..${targetMd?.endDate || ''}, ${targetMd?.days || 0} days)`,
    `Age Bracket For This MD: ${ageBracket.from} to ${ageBracket.to} years`,
    ``,
    `### COMPLETE 7-DOMAIN & 27-SCENARIO TAXONOMY (MUST COVER ALL 27 SCENARIOS)`,
    taxonomyText,
    ``,
    `### NATAL DICTIONARY BLUEPRINT (LAYER 1B COMPACT SLICE)`,
    compactNatal,
  ];

  if (noMoonMacroTransit) {
    userPromptParts.push(
      ``,
      `### OPTIONAL MACRO TRANSIT SUMMARY (MOON STRIPPED)`,
      noMoonMacroTransit.slice(0, 28000)
    );
  }

  const outputSchemaJson = JSON.stringify(
    {
      layer: 'LAYER_2_MD_CACHE',
      profileCode: natalCore.profileCode,
      mdLord: targetMd?.mdLord || mdLord,
      mdSpan: `${targetMd?.startDate || ''}..${targetMd?.endDate || ''}`,
      ageBracket,
      transitIncluded: Boolean(noMoonMacroTransit),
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
    `1. NO MOON TRANSITS: Moon transits are intentionally omitted at the multi-year AD layer so the entire AD fits cleanly inside the prompt boundary. ${
      noMoonMacroTransit
        ? 'Correlate the Moon-stripped macro transits (Jupiter, Saturn, Rahu/Ketu, Double Transits, Ingress/STA) with the AD natal promise.'
        : 'Base this AD Cache strictly on natal MD+AD promise (Zero Transits).'
    }`,
    `2. INHERIT CORRIDOR IDS: Link every scenario across ALL 7 domains & ${totalScenarios} scenarios back to its parent MD Corridor_ID and classify AD activationState: Peak_Trigger | Opening | Mixed_Tension | Blocked | Dormant.`,
    `3. COMPUTE ADCHAMBER & FULL AD CAPABILITY: Evaluate ${targetAd?.adLord || adLord} both where it sits AND across houses it rules, aspects, joins, and activates in Vargas relative to ${targetMd?.mdLord || mdLord} (5/9, 3/11, 6/8, 2/12 axis).`,
    `4. AGE BRACKET CALIBRATION: Calibrate narratives to Age Bracket ${ageBracket.from}–${ageBracket.to} years.`,
  ].join('\n');

  const mdSummaryBlock = mdCache
    ? JSON.stringify(mdCache, null, 2)
    : `{{LAYER_2_MD_CACHE_JSON_FOR_${(targetMd?.mdLord || mdLord).toUpperCase()}}}`;

  const userPromptParts = [
    `### TASK: GENERATE LAYER-3 ANTARDASHA (AD) CACHE`,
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
    adCache,
    adMacroNoMoonSummary,
    pdTransitWithMoon,
  } = params;

  const compactNatal = buildCompactNatalSlice(natalCore, houseStrength, balas, vargas, FOCUS_VARGAS);
  const pdNatalBody = natalCore.bodies.find(
    (b) => b.body.toLowerCase() === pdNode.pdLord.toLowerCase()
  );

  const systemInstruction = [
    `You are the Lifeline Layer-4/5 Pratyantardasha (PD) Event-Trigger Ledger Engine.`,
    `ARCHITECTURAL DESIGN RULES:`,
    `1. MOON RESTORATION AT PD LEVEL: Multi-year MD/AD layers stripped Moon transits. NOW in this specific ${pdNode.days}-day PD (${pdNode.pdLord}), Moon transits are FULLY RESTORED ([LUNAR], Tara Bala T1–T9, Chandra Bala, Chandrashtama, PAR Moon<->..., and G1/G2/G3 MoonStar & Moon7thAsp Gate hits).`,
    `2. PD FULL NATAL CAPABILITY (BEYOND WHERE PD SITS): Do NOT restrict ${pdNode.pdLord} only to the house it sits in! Evaluate every house ${pdNode.pdLord} owns (L#/M#), aspects via Drishti, shares via conjunction, anchors via Nakshatra dispositor & G1/G2/G3 gates, and activates across Vargas (D9, D10, D2, D4, D7, D30).`,
    `3. PRIMARY DATE TRIGGERS & RICH LEDGER COVERAGE: Prioritize PAR exchanges and G1/G2/G3 Gate hits combined with SD transitions, Planetary Ingresses, STA (retrograde/direct stations), and Lunar cycles to emit dated EventTriggerEntry objects across ALL 7 domains & relevant scenarios (emit 20–35 concrete dated event triggers for this PD slice—so across all 9 PDs the AD Ledger builds a rich ~180–250+ trigger dictionary ready for Downstream Q&A!).`,
    `4. ZERO PII & HONEST GROUNDING: Every dateWindow MUST fall inside or overlap ${pdNode.startDate}..${pdNode.endDate} based on real transit triggers in the slice.`,
  ].join('\n');

  const adContextText = adCache
    ? JSON.stringify(
        {
          adChamber: adCache.adChamber,
          macroTransitHighlights: adCache.macroTransitHighlights,
          domains: adCache.domains,
        },
        null,
        2
      )
    : `{{LAYER_3_AD_CACHE_FOR_${mdLord.toUpperCase()}_${adLord.toUpperCase()}}}`;

  const userPrompt = [
    `### TASK: GENERATE LAYER-4/5 EVENT-TRIGGER LEDGER SLICE FOR PD #${pdNode.index}`,
    `Dasha Slice: ${mdLord} MD > ${adLord} AD > ${pdNode.pdLord} PD`,
    `PD Date Window: ${pdNode.startDate}..${pdNode.endDate} (${pdNode.days} days)`,
    ``,
    `### PD LORD FULL NATAL CAPABILITY SNAPSHOT`,
    pdNatalBody
      ? `${pdNatalBody.body}: Sits in ${pdNatalBody.sign} (${pdNatalBody.housesLabel}, ${pdNatalBody.nakshatra} P${pdNatalBody.pada}) | Owns:${pdNatalBody.owns.join(',') || '-'} | AspectsL:${pdNatalBody.aspectsL.join(',') || '-'} | Conjunct:${pdNatalBody.conjunct.join(',') || '-'} | AspectedBy:${pdNatalBody.aspectedBy.join(',') || '-'} | Dignity:${pdNatalBody.dignity}`
      : `${pdNode.pdLord} placement from Layer 1B`,
    ``,
    `### FULL 7-DOMAIN & 27-SCENARIO IDS`,
    LIFELINE_DOMAINS.map(
      (d) => `${d.id}: ${d.scenarios.map((s) => `${s.id}(${s.label})`).join(', ')}`
    ).join('\n'),
    ``,
    `### NATAL BLUEPRINT SLICE`,
    compactNatal,
    ``,
    `### LAYER-3 AD CACHE & CORRIDORS`,
    adContextText,
    ``,
    `### AD MACRO TRANSITS (NO MOON — CONTEXT FOR SLOW PLANETS & DOUBLE TRANSIT)`,
    adMacroNoMoonSummary || 'Use slow planets inside PD slice below.',
    ``,
    `### PD MICRO TRANSIT SLICE (WITH FULL MOON, PAR, G1-G3 GATES & TRIGGER WINDOWS)`,
    pdTransitWithMoon.slice(0, 65000),
    ``,
    `### REQUIRED JSON OUTPUT FORMAT`,
    JSON.stringify(
      {
        pdIndex: pdNode.index,
        pdLord: pdNode.pdLord,
        pdSpan: `${pdNode.startDate}..${pdNode.endDate}`,
        pdCapabilitySummary:
          '2-3 sentences summarizing where PD lord sits + all houses it owns/aspects/unlocks across Vargas.',
        triggers: [
          {
            triggerId: `PD${pdNode.index}-${pdNode.pdLord.slice(0, 3).toUpperCase()}-001`,
            pdIndex: pdNode.index,
            pdLord: pdNode.pdLord,
            domainId: 'career',
            scenarioId: 'S1.1',
            corridorId: 'VEN-SAT-CAR-S1.1',
            dateWindow: `${pdNode.startDate}..${pdNode.endDate}`,
            primaryTrigger: 'GATE_G2 + PAR Moon<->Jupiter',
            lunarContext: 'Sampat T2 | CB:Fav',
            polarity: 'Supportive | Breakthrough | Mixed | Caution | Friction',
            eventDescription:
              'Concrete 2-line event trigger explaining what fires for this domain/scenario in this exact date window.',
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
            domainId: 'career | finance | relationships | family | property_legal | education_growth | health',
            scenarioId: 'S1.1..S7.4',
            corridorId: 'string',
            dateWindow: 'YYYY-MM-DD..YYYY-MM-DD',
            primaryTrigger: 'PAR / Gate G1-G3 / Ingress / STA / SD',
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

export function inferRelevantDomains(question: string): DomainId[] {
  const q = question.toLowerCase();
  const matched: DomainId[] = [];
  if (/(job|career|resign|laid|layoff|promot|boss|work|business|company|interview|offer|retire)/.test(q)) {
    matched.push('career');
  }
  if (/(money|salary|wealth|finance|debt|loan|invest|stock|profit|loss|income|bonus)/.test(q)) {
    matched.push('finance');
  }
  if (/(marri|spouse|wife|husband|partner|love|affair|divorce|separat|relationship|wedding)/.test(q)) {
    matched.push('relationships');
  }
  if (/(family|parent|mother|father|child|son|daughter|baby|home|sibling)/.test(q)) {
    matched.push('family');
  }
  if (/(house|property|land|flat|car|vehicle|court|legal|case|lawsuit|dispute|accident)/.test(q)) {
    matched.push('property_legal');
  }
  if (/(study|exam|degree|college|visa|abroad|foreign|travel|relocat|mentor|spirit)/.test(q)) {
    matched.push('education_growth');
  }
  if (/(health|sick|ill|hospital|surgery|stress|sleep|mental|disease|recover)/.test(q)) {
    matched.push('health');
  }
  return matched.length > 0 ? matched : ['career', 'finance', 'relationships'];
}

export function buildRuntimeQaPrompt(params: {
  question: string;
  profileCode: string;
  modelProfileLabel: string;
  adCache: AdCacheArtifact | null;
  ledger: PdLedgerArtifact;
  filteredDomains: DomainId[];
  filteredTriggers: EventTriggerEntry[];
}): { systemInstruction: string; userPrompt: string; outputSchemaJson: string } {
  const { question, profileCode, modelProfileLabel, adCache, ledger, filteredDomains, filteredTriggers } =
    params;

  const systemInstruction = [
    `You are the Lifeline Downstream Runtime Q&A Decision Engine (compatible with both Public and Private LLMs).`,
    `STRICT GROUNDING RULES:`,
    `1. LEDGER-GROUNDED TRUTH: Base your answer ONLY on the AD Cache & All-PD Event-Trigger Ledger supplied below—never hallucinate unlisted planetary transits or fake dates.`,
    `2. MULTI-PD CONTINUITY ACROSS THE ENTIRE AD: Notice that the ledger spans ALL PDs inside ${ledger.mdLord} MD > ${ledger.adLord} AD (${ledger.adSpan}). If the user asks about a past setback in one PD and when recovery happens (e.g., "I resigned my job in this PD/AD—when will I get my job back?"), scan EVERY upcoming PD slice in the AD for supporting/breakthrough triggers in that Domain/Scenario.`,
    `3. HONEST INFEASIBILITY CHECK: If the AD Cache scenarios and ALL PD event triggers in the ledger do NOT support the user's desired outcome within this AD window, state clearly and compassionately that this AD does NOT show a supporting trigger window (instead of inventing false hope).`,
    `4. SCENARIO-AWARE CLARITY: If the user's marital/employment situation isn't specified, distinguish the relevant Scenario IDs cleanly (e.g., S1.1 Restart vs. S1.2 Switch, or S3.2 Seeking vs. S3.4 Shadow).`,
    `5. CITE EXACT EVIDENCE: Return valid JSON with verdict, confidence, matchedDomainIds, keyWindows (citing exact PD, dateWindow, primaryTrigger, corridorId), and concise rationale.`,
  ].join('\n');

  const matchingScenarios = (adCache?.domains || [])
    .filter((d) => filteredDomains.includes(d.domainId))
    .map((d) => ({
      domainId: d.domainId,
      scenarios: d.scenarios,
    }));

  const userPrompt = [
    `### USER QUESTION`,
    `"${question}"`,
    ``,
    `### ACTIVE PROFILE & CACHE SOURCE`,
    `Profile: ${profileCode} | Source Cache Profile: ${modelProfileLabel}`,
    `Active AD Window Covered: ${ledger.mdLord} MD > ${ledger.adLord} AD (${ledger.adSpan})`,
    `PDs Covered Across AD: ${ledger.pdsProcessed.map((p) => `#${p.pdIndex} ${p.pdLord} (${p.pdSpan})`).join(' | ')}`,
    ``,
    `### AD CHAMBER & MATCHING SCENARIO PROMISES`,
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
    `### ALL-PD EVENT-TRIGGER LEDGER SLICE (${filteredTriggers.length} MATCHED TRIGGERS OUT OF ${ledger.totalTriggers} TOTAL)`,
    JSON.stringify(filteredTriggers, null, 2),
    ``,
    `### REQUIRED JSON RESPONSE SCHEMA`,
    JSON.stringify(
      {
        verdictSummary:
          'Direct 2-3 sentence answer stating clear timeline windows or honest non-support.',
        supportedInAd: true,
        matchedDomainIds: filteredDomains,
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
        matchedDomainIds: ['career'],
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
}): PromptBlueprintPreview[] {
  const { natalCore, houseStrength, balas, dashaTree, vargas, ageBracket, mdLord, adLord, pdLord } =
    params;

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
    noMoonMacroTransit:
      '{{AD_MACRO_TRANSITS_NO_MOON_STREAM — Moon [LUNAR], PAR Moon<->..., MoonSit & MoonStar stripped to fit multi-year AD cleanly}}',
  });

  const pdBuilt = buildPdLedgerPrompt({
    natalCore,
    houseStrength,
    balas,
    vargas,
    mdLord: targetMd?.mdLord || mdLord,
    adLord: targetAd?.adLord || adLord,
    pdNode: targetPd,
    adCache: null,
    adMacroNoMoonSummary: '{{AD_MACRO_TRANSITS_NO_MOON_HIGHLIGHTS}}',
    pdTransitWithMoon:
      '{{PD_MICRO_TRANSIT_SLICE_WITH_FULL_MOON — [LUNAR], PAR Moon<->..., ADCHAMBER + G1/G2/G3 Gates, [TRIGGER WINDOWS], SD transitions}}',
  });

  const sampleLedger: PdLedgerArtifact = {
    layer: 'LAYER_4_5_AD_LEDGER',
    modelProfile: 'gemini',
    modelUsed: 'gemini-4-hydrogen',
    profileCode: natalCore.profileCode,
    mdLord: targetMd?.mdLord || mdLord,
    adLord: targetAd?.adLord || adLord,
    adSpan: `${targetAd?.startDate || ''}..${targetAd?.endDate || ''}`,
    generatedAt: new Date().toISOString(),
    pdsProcessed: (targetAd?.pds || []).map((p) => ({
      pdIndex: p.index,
      pdLord: p.pdLord,
      pdSpan: `${p.startDate}..${p.endDate}`,
      triggerCount: 25,
      pdCapabilitySummary: `Natal capability & Gates for ${p.pdLord}`,
    })),
    totalTriggers: 225,
    triggers: [
      {
        triggerId: 'PD2-MER-001',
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
          '{{REAL_ALL_9_PD_EVENT_TRIGGERS_INJECTED_FROM_CACHES_<PROFILE>_LEDGER_JSON}}',
      },
    ],
  };

  const qaBuilt = buildRuntimeQaPrompt({
    question:
      'I resigned from my job during this PD/AD. What is the timeline when I will get a new job back, or does this AD not support it?',
    profileCode: natalCore.profileCode,
    modelProfileLabel: 'Gemini / Anthropic Dual Cache',
    adCache: null,
    ledger: sampleLedger,
    filteredDomains: ['career', 'finance'],
    filteredTriggers: sampleLedger.triggers,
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
      transitPolicy: 'ZERO / NO-MOON TRANSIT — Pure Natal Blueprint + Age Bracket Calibration',
      targetWindowLabel: `${targetMd?.mdLord || mdLord} MD (${targetMd?.startDate || ''}..${targetMd?.endDate || ''})`,
      systemInstruction: mdBuilt.systemInstruction,
      userPrompt: mdBuilt.userPrompt,
      outputSchemaJson: mdBuilt.outputSchemaJson,
      metrics: makeMetrics(mdBuilt.systemInstruction, mdBuilt.userPrompt, false, false),
    },
    {
      layer: 'AD',
      title: '02. Antardasha (AD) Cache Prompt',
      subtitle: 'AD unfolding & ADCHAMBER correlated against Moon-stripped AD macro transits.',
      transitPolicy: 'NO MOON TRANSITS — Slow/Fast Macro Transits Only (Fits 3.5-Yr AD Window)',
      targetWindowLabel: `${targetMd?.mdLord || mdLord} > ${targetAd?.adLord || adLord} (${targetAd?.startDate || ''}..${targetAd?.endDate || ''})`,
      systemInstruction: adBuilt.systemInstruction,
      userPrompt: adBuilt.userPrompt,
      outputSchemaJson: adBuilt.outputSchemaJson,
      metrics: makeMetrics(adBuilt.systemInstruction, adBuilt.userPrompt, true, false),
    },
    {
      layer: 'PD',
      title: '03. Pratyantardasha (PD) Event-Trigger Ledger Prompt',
      subtitle: 'Iterates every PD across the AD with restored Moon transits + full PD natal capability.',
      transitPolicy: 'FULL MOON RESTORED — PAR + G1–G3 Gates + Ingress/STA across all 9 PDs',
      targetWindowLabel: `${targetMd?.mdLord || mdLord} > ${targetAd?.adLord || adLord} > ${targetPd.pdLord} (${targetPd.startDate}..${targetPd.endDate})`,
      systemInstruction: pdBuilt.systemInstruction,
      userPrompt: pdBuilt.userPrompt,
      outputSchemaJson: pdBuilt.outputSchemaJson,
      metrics: makeMetrics(pdBuilt.systemInstruction, pdBuilt.userPrompt, true, true),
    },
    {
      layer: 'QA',
      title: '04. Downstream Runtime Q&A Prompt',
      subtitle: 'Scans the entire all-9-PD AD Ledger by Domain & Scenario for Public or Private LLMs.',
      transitPolicy: 'LEDGER-GROUNDED Q&A — Scans All PDs in AD or Reports Non-Support',
      targetWindowLabel: `AD Ledger Q&A (${targetMd?.mdLord || mdLord} > ${targetAd?.adLord || adLord})`,
      systemInstruction: qaBuilt.systemInstruction,
      userPrompt: qaBuilt.userPrompt,
      outputSchemaJson: qaBuilt.outputSchemaJson,
      metrics: makeMetrics(qaBuilt.systemInstruction, qaBuilt.userPrompt, true, true),
    },
  ];
}
