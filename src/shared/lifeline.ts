export type DomainId =
  | 'career'
  | 'finance'
  | 'relationships'
  | 'family'
  | 'property_legal'
  | 'education_growth'
  | 'health';

export type ModelProfileId = 'gemini' | 'anthropic';

export interface ScenarioDefinition {
  id: string;
  label: string;
  description: string;
}

export interface DomainDefinition {
  id: DomainId;
  name: string;
  shortLabel: string;
  houses: string[];
  vargas: string[];
  karakas: string[];
  scenarios: ScenarioDefinition[];
}

export const LIFELINE_DOMAINS: DomainDefinition[] = [
  {
    id: 'career',
    name: 'Career & Authority',
    shortLabel: 'Career',
    houses: ['L10', 'L6', 'L11', 'L1', 'L9'],
    vargas: ['D1', 'D9', 'D10'],
    karakas: ['Sun', 'Saturn', 'Mercury', 'Mars'],
    scenarios: [
      {
        id: 'S1.1',
        label: 'Unemployed / Job Seeker / Restart',
        description: 'Income gap, competitive interviews, breakthrough offers, or career restarts.',
      },
      {
        id: 'S1.2',
        label: 'Private / Corporate Employee',
        description: 'Appraisals, title elevation, internal politics, layoffs/restructuring, job switch, or onsite shifts.',
      },
      {
        id: 'S1.3',
        label: 'Government / Public Sector / PSU',
        description: 'Departmental promotions, grade jumps, routine or forced transfers, vigilance/audit scrutiny.',
      },
      {
        id: 'S1.4',
        label: 'Business / Self-Employed / Consulting',
        description: 'Client pipeline, venture scaling, partner friction, working-capital squeeze, regulatory checks.',
      },
      {
        id: 'S1.5',
        label: 'Senior Transition / Advisory / Retirement',
        description: 'Executive wind-down, advisory/board pivot, retirement settlements, legacy roles.',
      },
    ],
  },
  {
    id: 'finance',
    name: 'Finance, Wealth & Assets',
    shortLabel: 'Finance',
    houses: ['L2', 'L11', 'L5', 'L9', 'L8', 'L12'],
    vargas: ['D1', 'D2', 'D11'],
    karakas: ['Jupiter', 'Venus', 'Mercury', 'Rahu'],
    scenarios: [
      {
        id: 'S2.1',
        label: 'Active Income & Cashflow',
        description: 'Salary/fee progression, bonuses, arrears, liquidity delays, or sudden cash inflow.',
      },
      {
        id: 'S2.2',
        label: 'Investments, Speculation & Capital Markets',
        description: 'Equity/trading gains vs. speculative drawdowns, windfalls, and joint/inherited wealth.',
      },
      {
        id: 'S2.3',
        label: 'Debt, Loans, Losses & Hidden Outflows',
        description: 'Credit strain, high-interest liabilities, medical/legal outflows, unexpected losses.',
      },
      {
        id: 'S2.4',
        label: 'Asset Accumulation & Net-Worth Consolidation',
        description: 'Long-term savings, reserves, bullion/fixed-income accumulation, compounding stability.',
      },
    ],
  },
  {
    id: 'relationships',
    name: 'Marriage, Relationships & Private Affairs',
    shortLabel: 'Relationships',
    houses: ['L7', 'L5', 'L11', 'L12', 'L8', 'L2'],
    vargas: ['D1', 'D9', 'D7'],
    karakas: ['Venus', 'Jupiter', 'Moon', 'Mars', 'Rahu'],
    scenarios: [
      {
        id: 'S3.1',
        label: 'Married (Harmony vs. Friction)',
        description: 'Domestic harmony, emotional closeness, ego clashes, in-law tension, distance vs. reconciliation.',
      },
      {
        id: 'S3.2',
        label: 'Unmarried & Actively Seeking Marriage',
        description: 'Matchmaking momentum, family negotiations, engagement windows, delays/obstacles.',
      },
      {
        id: 'S3.3',
        label: 'Unmarried & Not Seeking / Unconventional Path',
        description: 'Conscious independence, non-traditional partnerships, live-in or long-distance bonds.',
      },
      {
        id: 'S3.4',
        label: 'Private / Shadow / Known or Hidden Affairs',
        description: 'Secret attractions, known or undisclosed affairs, third-party pull, exposure risk vs. discretion.',
      },
      {
        id: 'S3.5',
        label: 'Separation, Divorce & Second Union',
        description: 'Dissolution pressure, legal/alimony settlements, emotional recovery, second marriage opening.',
      },
    ],
  },
  {
    id: 'family',
    name: 'Family, Home, Children & Lineage',
    shortLabel: 'Family',
    houses: ['L4', 'L2', 'L5', 'L9', 'L12', 'L3'],
    vargas: ['D1', 'D4', 'D7', 'D12'],
    karakas: ['Moon', 'Jupiter', 'Sun'],
    scenarios: [
      {
        id: 'S4.1',
        label: 'Domestic Peace & Residence',
        description: 'Home relocation, renovation, domestic comfort vs. household friction.',
      },
      {
        id: 'S4.2',
        label: 'Parents & Elders',
        description: 'Parental health vulnerability, caregiving duties, paternal/maternal support or rift.',
      },
      {
        id: 'S4.3',
        label: 'Children, Conception & Parenting',
        description: 'Fertility/childbirth timing, children education/career milestones, parent-child dynamics.',
      },
      {
        id: 'S4.4',
        label: 'Extended Kin, Siblings & Ancestral Matters',
        description: 'Sibling closeness vs. distance, family rituals, ancestral property or lineage duties.',
      },
    ],
  },
  {
    id: 'property_legal',
    name: 'Property, Real Estate, Vehicles & Legal',
    shortLabel: 'Property & Legal',
    houses: ['L4', 'L6', 'L8', 'L12', 'L9'],
    vargas: ['D1', 'D4', 'D6', 'D8', 'D30'],
    karakas: ['Mars', 'Saturn', 'Venus', 'Ketu', 'Jupiter'],
    scenarios: [
      {
        id: 'S5.1',
        label: 'Property Acquisition, Construction & Vehicles',
        description: 'Buying/selling real estate, loan sanction, vehicle purchase/damage, registration bottlenecks.',
      },
      {
        id: 'S5.2',
        label: 'Property Disputes & Partition',
        description: 'Title defects, tenant/landlord conflicts, ancestral partition deadlock vs. settlement.',
      },
      {
        id: 'S5.3',
        label: 'Civil, Tax, Corporate & Criminal Litigation',
        description: 'Legal notices, court hearings, regulatory/tax scrutiny, victory vs. out-of-court compromise.',
      },
      {
        id: 'S5.4',
        label: 'Accidents, Theft & Sudden Disruption Protection',
        description: 'Physical/asset mishaps, fraud exposure, insurance recovery, protective chart buffers.',
      },
    ],
  },
  {
    id: 'education_growth',
    name: 'Education, Skill Growth, Mentorship & Travel',
    shortLabel: 'Growth & Travel',
    houses: ['L5', 'L4', 'L9', 'L3', 'L12'],
    vargas: ['D1', 'D9', 'D20', 'D24'],
    karakas: ['Mercury', 'Jupiter', 'Ketu'],
    scenarios: [
      {
        id: 'S6.1',
        label: 'Formal Degrees, Competitive Exams & Admissions',
        description: 'Exam focus, merit ranks, academic admissions, or study interruptions.',
      },
      {
        id: 'S6.2',
        label: 'Professional Upskilling, Research & Certifications',
        description: 'Executive training, technical specialization, credentials, publishing/recognition.',
      },
      {
        id: 'S6.3',
        label: 'Mentorship, Spirituality & Inner Shift',
        description: 'Guru/mentor arrival, philosophical pivots, contemplative retreats, dharmic alignment.',
      },
      {
        id: 'S6.4',
        label: 'Short Journeys & Foreign Relocation / Visa',
        description: 'Work travel, visa/immigration approvals, overseas residence vs. return home.',
      },
    ],
  },
  {
    id: 'health',
    name: 'Health, Vitality & Vulnerability',
    shortLabel: 'Health',
    houses: ['L1', 'L6', 'L8', 'L12'],
    vargas: ['D1', 'D6', 'D27', 'D30'],
    karakas: ['Sun', 'Moon', 'Saturn', 'Mars'],
    scenarios: [
      {
        id: 'S7.1',
        label: 'Baseline Energy, Immunity & Recovery',
        description: 'Stamina cycles, convalescence, routine/diet responsiveness, physical resilience.',
      },
      {
        id: 'S7.2',
        label: 'Chronic, Lifestyle & Metabolic Vulnerabilities',
        description: 'Recurrent sensitivities tied to low-SAV houses and afflicted natal significators.',
      },
      {
        id: 'S7.3',
        label: 'Acute Episodes, Procedures & Hospitalization Risk',
        description: 'Sudden inflammatory, surgical, or injury windows when L6/L8/L12 triggers align.',
      },
      {
        id: 'S7.4',
        label: 'Mental Load, Sleep & Nervous Stress',
        description: 'Anxiety, burnout, sleep disruption, isolation patterns (Moon/Saturn/Rahu/L12 links).',
      },
    ],
  },
];

export interface AgeBracket {
  from: number;
  to: number;
}

export interface GrahaPlacement {
  body: string;
  sign: string;
  signSanskrit: string;
  signNumber: number;
  housesLabel: string;
  houseL: number | null;
  houseM: number | null;
  houseBC: number | null;
  degree: string;
  absLongitude: number;
  nakshatra: string;
  pada: number;
  owns: string[];
  nature: string;
  dignity: string;
  retrograde: boolean;
  combust: boolean;
  combustOrb: string | null;
  neechaBhanga: string | null;
  sav: number | null;
  bav: number | null;
  conjunct: string[];
  aspectsL: string[];
  aspectedBy: string[];
  avastha: string;
}

export interface NatalCoreArtifact {
  profileCode: string;
  piiIncluded: false;
  identityFieldsIncluded: string;
  schemaVersion: string;
  birthLagna: {
    sign: string;
    signSanskrit: string;
    signNumber: number;
    degree: string;
    absLongitude: number;
    nakshatra: string;
    pada: number;
  };
  birthRashi: {
    sign: string;
    signSanskrit: string;
    signNumber: number;
  };
  birthStar: {
    nakshatra: string;
    lord: string;
    pada: number;
  };
  calculationBasis: {
    ayanamsa: string;
    lunarNode: string;
    dayBirth: string;
    vara: string;
    hora: string;
  };
  birthDashaBalance: {
    startingMahadashaLord: string;
    remainingBalanceText: string;
  };
  lordships: Record<string, { ownsL: string[]; ownsM: string[] }>;
  bodies: GrahaPlacement[];
}

export interface HouseEntry {
  houseNumber: number;
  houseLabel: string;
  sign: string;
  signNumber: number;
  lord: string;
  lordSitsText: string;
  sav: number;
  savRating: 'Strong' | 'Neutral' | 'Friction';
  occupants: string[];
  aspectedBy: string[];
  bhavaChalitCusp: {
    degree: string;
    sign: string;
    signSanskrit: string;
    absLongitude: number;
    nakshatra: string;
    pada: number;
    nakshatraLord: string;
  } | null;
}

export interface DomainBaselinePromise {
  domainId: DomainId;
  domainName: string;
  sourceAspectName: string;
  promiseScore: number;
  tier: string;
  summary: string;
  houses: string[];
  vargas: string[];
  karakas: string[];
  detail: string;
}

export interface HouseStrengthAndStarsArtifact {
  profileCode: string;
  houses: HouseEntry[];
  domainBaseline7: DomainBaselinePromise[];
}

export interface AshtakavargaAndBalasArtifact {
  profileCode: string;
  shadbala: Array<{
    planet: string;
    ratio: number;
    virupas: string;
    percent: number;
    strengthLabel: string;
    components: Record<string, number>;
    ishta: number;
    kashta: number;
    vimsopaka: string;
  }>;
  savByHouse: Record<string, number>;
  savTotal: number;
  bavByPlanet: Record<string, { sum: number; houses: Record<string, number> }>;
  sodhyaPindas: Array<{
    planet: string;
    rasi: number;
    graha: number;
    sodhya: number;
    percent: number;
  }>;
  yogasAndDoshas: {
    rajaYogas: string[];
    generalYogas: string[];
    doshas: string[];
  };
  jaimini: {
    charaKarakas: Record<string, string>;
    karakamsa: string;
    arudhaPadas: Record<string, string>;
    specialLagnas: Record<string, string>;
  };
}

export interface PdNode {
  index: number;
  mdLord: string;
  adLord: string;
  pdLord: string;
  startDate: string;
  endDate: string;
  days: number;
}

export interface AdNode {
  code: string;
  mdLord: string;
  adLord: string;
  startDate: string;
  endDate: string;
  days: number;
  pds: PdNode[];
}

export interface MdNode {
  index: number;
  mdLord: string;
  startDate: string;
  endDate: string;
  days: number;
  ads: AdNode[];
}

export interface DashaMasterTreeArtifact {
  profileCode: string;
  spanLabel: string;
  totalMds: number;
  totalPds: number;
  mahadashas: MdNode[];
}

export interface VargaBodyPlacement {
  body: string;
  sign: string;
  signSanskrit: string;
  signNumber: number;
  houseFromVargaLagna: number;
  degree: string;
  absLongitude: number;
  nakshatra: string;
  pada: number;
  retrograde: boolean;
}

export interface VargaChartEntry {
  code: string;
  division: number;
  name: string;
  source: 'REST_NATAL_V1' | 'COMPUTED_D1_ZODIACAL';
  lagna: {
    sign: string;
    signSanskrit: string;
    signNumber: number;
    degree: string;
    absLongitude: number;
    nakshatra: string;
    pada: number;
  };
  bodies: VargaBodyPlacement[];
}

export interface VargasCatalogArtifact {
  profileCode: string;
  totalCharts: number;
  restParsedCount: number;
  computedCount: number;
  charts: VargaChartEntry[];
}

export interface ManifestArtifact {
  personId: string;
  restSourceEndpoint: string;
  sourceMode: 'rest' | 'raw' | 'sample';
  generatedAt: string;
  schemaVersion: string;
  vargasSummary: {
    totalCharts: number;
    restParsedCount: number;
    computedCount: number;
  };
  artifacts: Array<{
    fileName: string;
    layer: '1A' | '1B';
    description: string;
    bytes: number;
  }>;
}

export interface ProfileSummary {
  personId: string;
  onboardedAt: string;
  updatedAt: string;
  sourceMode: 'rest' | 'raw' | 'sample';
  birthLagnaLabel: string;
  birthRashiLabel: string;
  birthStarLabel: string;
  totalVargas: number;
  cachedSummary: {
    gemini: { mdCount: number; adCount: number; ledgerCount: number };
    anthropic: { mdCount: number; adCount: number; ledgerCount: number };
  };
}

export interface AppSettings {
  natalEndpointTemplate: string;
  transitEndpointTemplate: string;
  maxMonthsPerTransitChunk: number;
  geminiModel: string;
  anthropicModel: string;
  anthropicBaseUrl: string;
  anthropicHasApiKey: boolean;
  qaProvider: 'gemini' | 'anthropic' | 'private';
  privateLlmBaseUrl: string;
  privateLlmModel: string;
  privateLlmAuthHeaderName: string;
  privateLlmHasAuthToken: boolean;
}

export interface PromptBlueprintPreview {
  layer: 'MD' | 'AD' | 'PD' | 'QA';
  title: string;
  subtitle: string;
  transitPolicy: string;
  targetWindowLabel: string;
  systemInstruction: string;
  userPrompt: string;
  outputSchemaJson: string;
  metrics: {
    totalCharacters: number;
    estimatedTokens: number;
    domainCount: number;
    scenarioCount: number;
    transitIncluded: boolean;
    moonIncluded: boolean;
    piiIncluded: false;
  };
}

export interface MdCacheArtifact {
  layer: 'LAYER_2_MD_CACHE';
  modelProfile: ModelProfileId;
  modelUsed: string;
  profileCode: string;
  mdLord: string;
  mdSpan: string;
  ageBracket: AgeBracket;
  generatedAt: string;
  transitIncluded: boolean;
  mdLordProfile: {
    d1Placement: string;
    ownsHouses: string[];
    nakshatraDispositorChain: string;
    shadbalaAndVimsopaka: string;
    macroTheme: string;
  };
  domains: Array<{
    domainId: DomainId;
    domainName: string;
    baselinePromiseScore: number;
    scenarios: Array<{
      scenarioId: string;
      scenarioLabel: string;
      corridorId: string;
      polarity: string;
      ageRelevance: string;
      activatedHouses: string[];
      vargaConfirmations: string[];
      macroPromise: string;
    }>;
  }>;
}

export interface AdCacheArtifact {
  layer: 'LAYER_3_AD_CACHE';
  modelProfile: ModelProfileId;
  modelUsed: string;
  profileCode: string;
  mdLord: string;
  adLord: string;
  adSpan: string;
  ageBracket: AgeBracket;
  generatedAt: string;
  transitIncluded: boolean;
  adChamber: {
    adLordPlacement: string;
    ruledHouses: string[];
    mdAdAxis: string;
    netChamberTone: string;
  };
  macroTransitHighlights: string[];
  domains: Array<{
    domainId: DomainId;
    scenarios: Array<{
      scenarioId: string;
      parentCorridorId: string;
      adCorridorId: string;
      activationState: string;
      adUnfoldingNarrative: string;
    }>;
  }>;
}

export interface EventTriggerEntry {
  triggerId: string;
  pdIndex: number;
  pdLord: string;
  domainId: DomainId;
  scenarioId: string;
  corridorId: string;
  dateWindow: string;
  primaryTrigger: string;
  lunarContext: string;
  polarity: 'Supportive' | 'Breakthrough' | 'Mixed' | 'Caution' | 'Friction';
  eventDescription: string;
}

export interface PdDomainLedgerArtifact {
  layer: 'LAYER_4_5_DOMAIN_LEDGER';
  modelProfile: ModelProfileId;
  modelUsed: string;
  profileCode: string;
  mdLord: string;
  adLord: string;
  adSpan: string;
  domainId: DomainId;
  domainName: string;
  fileName: string;
  bytes: number;
  generatedAt: string;
  pdsProcessed: Array<{
    pdIndex: number;
    pdLord: string;
    pdSpan: string;
    triggerCount: number;
    pdCapabilitySummary: string;
  }>;
  totalTriggers: number;
  triggers: EventTriggerEntry[];
}

export function getModelProfileLabel(profile: ModelProfileId): string {
  return profile === 'anthropic' ? 'Anthropic Claude' : 'Gemini';
}

export interface TransitBundleMetadata {
  adKey: string;
  mdLord: string;
  adLord: string;
  fromDate: string;
  toDate: string;
  chunkCount: number;
  sourceMode: 'rest' | 'raw' | 'sample';
  rawBytes: number;
  noMoonBytes: number;
  compressionRatioPercent: number;
  monthsFound: string[];
  updatedAt: string;
}
