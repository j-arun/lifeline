import {
  LIFELINE_DOMAINS,
  type DashaMasterTreeArtifact,
  type DomainId,
  type EventTriggerEntry,
  type HouseStrengthAndStarsArtifact,
  type PdDomainLedgerArtifact,
} from '../shared/lifeline';

export type TreeSentiment = 'positive' | 'neutral' | 'caution';

export interface TreeMonthSlot {
  monthKey: string; // YYYY-MM
  shortLabel: string; // e.g. "Jun 26"
  fullLabel: string; // e.g. "Jun 2026"
  pdLabels: string[]; // e.g. ["PD #1 Mercury", "PD #2 Ketu"]
  pdIndices: number[];
  primaryPdLabel: string;
}

export interface EventTreeNode {
  id: string;
  triggerId: string;
  domainId: DomainId;
  domainName: string;
  domainShortLabel: string;
  mdLord: string;
  adLord: string;
  pdIndex: number;
  pdLord: string;
  pdLabel: string;
  monthKey: string;
  monthLabel: string;
  dateWindow: string;
  sentiment: TreeSentiment;
  polarity: EventTriggerEntry['polarity'];
  treeNote: string;
  transitionTag: string | null;
  primaryTrigger: string;
  lunarContext: string;
  scenarioId: string;
  corridorId: string;
  eventDescription: string;
  isStructuralStub?: boolean;
}

export interface DomainTreeBranch {
  domainId: DomainId;
  domainName: string;
  shortLabel: string;
  baselineScore: number;
  ledgerLoaded: boolean;
  positiveCount: number;
  neutralCount: number;
  cautionCount: number;
  nodes: EventTreeNode[];
}

export interface EventTreeModel {
  personId: string;
  adWindows: Array<{ key: string; label: string; mdLord: string; adLord: string; span: string }>;
  months: TreeMonthSlot[];
  domains: DomainTreeBranch[];
  allNodes: EventTreeNode[];
  hasRealLedgers: boolean;
  totalPositive: number;
  totalNeutral: number;
  totalCaution: number;
}

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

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
  sep: 9,
  sept: 9,
  october: 10,
  oct: 10,
  november: 11,
  nov: 11,
  december: 12,
  dec: 12,
};

export function formatMonthKey(monthKey: string): { shortLabel: string; fullLabel: string } {
  const m = monthKey.match(/^(\d{4})-(\d{2})$/);
  if (!m) return { shortLabel: monthKey, fullLabel: monthKey };
  const year = Number(m[1]);
  const monthIdx = Number(m[2]) - 1;
  const monName = SHORT_MONTHS[monthIdx] || m[2];
  return {
    shortLabel: `${monName} '${String(year).slice(2)}`,
    fullLabel: `${monName} ${year}`,
  };
}

export function extractMonthKeysFromWindow(dateWindow: string, fallbackSpan?: string): string[] {
  const raw = String(dateWindow || fallbackSpan || '').trim();
  const isoDates = raw.match(/\d{4}-\d{2}-\d{2}/g);
  const startIso = isoDates?.[0];
  if (startIso) {
    const endIso = isoDates[isoDates.length - 1] ?? startIso;
    const sm = startIso.match(/^(\d{4})-(\d{2})/);
    const em = endIso.match(/^(\d{4})-(\d{2})/);
    if (sm && em) {
      let y = Number(sm[1]);
      let m = Number(sm[2]);
      const endY = Number(em[1]);
      const endM = Number(em[2]);
      const keys: string[] = [];
      let guard = 0;
      while ((y < endY || (y === endY && m <= endM)) && guard < 36) {
        keys.push(`${y}-${String(m).padStart(2, '0')}`);
        m++;
        if (m > 12) {
          m = 1;
          y++;
        }
        guard++;
      }
      if (keys.length > 0) return keys;
    }
  }

  // Fallback: "June 2026" style
  const namedMatches = Array.from(
    raw.matchAll(
      /\b(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)\s+(\d{4})\b/gi
    )
  );
  if (namedMatches.length > 0) {
    const keys = namedMatches
      .map((match) => {
        const mn = MONTH_NAME_MAP[match[1].toLowerCase()];
        const yr = Number(match[2]);
        return mn ? `${yr}-${String(mn).padStart(2, '0')}` : '';
      })
      .filter(Boolean);
    if (keys.length > 0) return Array.from(new Set(keys)).sort();
  }

  // Fallback: YYYY-MM
  const ym = raw.match(/\b(\d{4}-\d{2})\b/g);
  if (ym && ym.length > 0) {
    return Array.from(new Set(ym)).sort();
  }

  return [];
}

export function polarityToSentiment(polarity: EventTriggerEntry['polarity']): TreeSentiment {
  if (polarity === 'Breakthrough' || polarity === 'Supportive') return 'positive';
  if (polarity === 'Caution' || polarity === 'Friction') return 'caution';
  return 'neutral';
}

function cleanShortPhrase(text: string, maxLen = 40): string {
  const cleaned = text
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\b(under|during|with|via|through|while|alongside|amid|from)\s+the\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';
  if (cleaned.length <= maxLen) return cleaned;
  const words = cleaned.split(' ');
  let out = '';
  for (const w of words) {
    if ((out + ' ' + w).trim().length > maxLen - 1) break;
    out = (out + ' ' + w).trim();
  }
  return out ? `${out}…` : cleaned.slice(0, maxLen - 1) + '…';
}

/**
 * Distills precise domain event jargon from the actual ledger eventDescription,
 * primaryTrigger, scenarioId, and polarity so each 3D tree node carries a sharp,
 * domain-authentic tree note (e.g., "Friction in love", "Friction resolved · Affection",
 * "Revenue income inflow", "Revenue income stops").
 */
export function distillPreciseTreeNote(
  trigger: EventTriggerEntry,
  sentiment: TreeSentiment
): string {
  const desc = (trigger.eventDescription || '').trim();
  const trig = (trigger.primaryTrigger || '').trim();
  const lower = `${desc} ${trig}`.toLowerCase();

  // Domain-grounded semantic pattern matching anchored in real ledger descriptions
  if (trigger.domainId === 'relationships') {
    if (/\b(resolv|reconcil|ease|mend|heal|repair|bridge|clear)\b/.test(lower)) {
      if (/\b(affect|love|emot|bond|warm|intimac|partner)\b/.test(lower)) {
        return 'Friction resolved · Affection rises';
      }
      return 'Relationship friction resolved';
    }
    if (/\b(advanc|deepen|bloom|affection|intimac|romanc|engagement|union|harmony)\b/.test(lower)) {
      return sentiment === 'caution'
        ? 'Emotional pull · Discretion caution'
        : 'Advance in affection & emotion';
    }
    if (/\b(secret|shadow|third[- ]party|affair|hidden|expos|tempt)\b/.test(lower)) {
      return sentiment === 'positive'
        ? 'Private bond clarity'
        : 'Shadow affair · Exposure risk';
    }
    if (/\b(separat|divorc|distance|cold|ego|clash|argument|friction|strain|conflict)\b/.test(lower)) {
      return 'Friction in love / bond';
    }
  }

  if (trigger.domainId === 'finance') {
    if (/\b(stop|halt|stall|freeze|dry|pause|cut|loss|outflow|debt|drain|drawdown)\b/.test(lower)) {
      if (/\b(income|revenue|salary|cashflow|inflow|pay|fee)\b/.test(lower)) {
        return 'Revenue income stops / stalls';
      }
      return 'Liquidity drain & outflow';
    }
    if (/\b(delay|slow|bottleneck|defer|pending|tight)\b/.test(lower)) {
      return 'Revenue inflow delayed';
    }
    if (/\b(revenue|income|salary|bonus|profit|gain|inflow|cashflow|windfall|arrear)\b/.test(lower)) {
      return sentiment === 'positive'
        ? 'Revenue income inflow'
        : 'Mixed cashflow · Outflow watch';
    }
    if (/\b(invest|equity|market|asset|wealth|reserve|savings|compound)\b/.test(lower)) {
      return sentiment === 'caution'
        ? 'Capital drawdown caution'
        : 'Asset & reserve accumulation';
    }
  }

  if (trigger.domainId === 'career') {
    if (/\b(promot|elevat|title|authority|breakthrough|offer|launch|recognition|award)\b/.test(lower)) {
      return 'Authority & role advancement';
    }
    if (/\b(layoff|terminat|demot|friction|politic|scrutiny|audit|clash|stall)\b/.test(lower)) {
      return 'Role friction & scrutiny';
    }
    if (/\b(switch|pivot|transfer|relocat|restart|interview|consult|venture)\b/.test(lower)) {
      return sentiment === 'caution'
        ? 'Forced role transition risk'
        : 'Career transition opening';
    }
  }

  if (trigger.domainId === 'family') {
    if (/\b(parent|elder|mother|father)\b/.test(lower) && /\b(health|care|strain|vulnerab|risk)\b/.test(lower)) {
      return 'Elder health & care watch';
    }
    if (/\b(child|conception|parenting|son|daughter)\b/.test(lower)) {
      return sentiment === 'caution'
        ? 'Child / parenting strain'
        : 'Children milestone progress';
    }
    if (/\b(peace|warm|harmony|home|reunion|ancestral)\b/.test(lower) && sentiment === 'positive') {
      return 'Domestic peace & support';
    }
    if (/\b(friction|clash|dispute|rift|tension|stress)\b/.test(lower)) {
      return 'Household tension alert';
    }
  }

  if (trigger.domainId === 'property_legal') {
    if (/\b(acquir|buy|purchase|deed|registr|vehicle|construct|possession)\b/.test(lower)) {
      return sentiment === 'caution'
        ? 'Property / vehicle bottleneck'
        : 'Property / asset acquisition';
    }
    if (/\b(settl|resolv|victory|relief|clear)\b/.test(lower)) {
      return 'Legal / title friction resolved';
    }
    if (/\b(litigat|notice|court|dispute|tax|penalty|accident|theft)\b/.test(lower)) {
      return 'Legal / asset dispute risk';
    }
  }

  if (trigger.domainId === 'education_growth') {
    if (/\b(visa|overseas|foreign|relocat|travel|immigrat)\b/.test(lower)) {
      return sentiment === 'caution'
        ? 'Travel / visa delay caution'
        : 'Foreign travel / visa window';
    }
    if (/\b(mentor|guru|spirit|retreat|insight|wisdom)\b/.test(lower)) {
      return 'Mentorship & inner growth';
    }
    if (/\b(exam|degree|certif|skill|research|admiss)\b/.test(lower)) {
      return sentiment === 'caution'
        ? 'Study / exam pressure'
        : 'Credential & skill advance';
    }
  }

  if (trigger.domainId === 'health') {
    if (/\b(recover|vital|improv|stamina|heal|resilien)\b/.test(lower)) {
      return 'Vitality & recovery rise';
    }
    if (/\b(sleep|burnout|stress|anxiety|mental|nervous)\b/.test(lower)) {
      return 'Sleep & nervous stress watch';
    }
    if (/\b(acute|hospit|surger|injur|inflam|chronic|flare)\b/.test(lower)) {
      return 'Health flare / acute caution';
    }
  }

  // Fallback: extract exact opening clause from the ledger's eventDescription
  if (desc) {
    const firstSentence = desc.split(/[.;!?]\s+/)[0] || desc;
    const stripped = firstSentence
      .replace(/^(this window|expect|likely|potential|window of|periods? of|transit indicates)\s+/i, '')
      .trim();
    const candidate = cleanShortPhrase(stripped, 38);
    if (candidate) return candidate;
  }

  if (trig) {
    return cleanShortPhrase(trig, 38);
  }

  return `${trigger.scenarioId} ${trigger.polarity}`;
}

export function buildEventTreeModel(params: {
  personId: string;
  domainLedgers: PdDomainLedgerArtifact[];
  dashaTree: DashaMasterTreeArtifact;
  houseStrength: HouseStrengthAndStarsArtifact;
  selectedAdKey?: string | 'all';
}): EventTreeModel {
  const { personId, domainLedgers, dashaTree, houseStrength, selectedAdKey = 'all' } = params;

  const adWindowMap = new Map<
    string,
    { key: string; label: string; mdLord: string; adLord: string; span: string }
  >();

  for (const l of domainLedgers) {
    const key = `${l.mdLord.toLowerCase()}_${l.adLord.toLowerCase()}`;
    if (!adWindowMap.has(key)) {
      adWindowMap.set(key, {
        key,
        label: `${l.mdLord} > ${l.adLord} AD`,
        mdLord: l.mdLord,
        adLord: l.adLord,
        span: l.adSpan,
      });
    }
  }

  const scopedLedgers =
    selectedAdKey === 'all'
      ? domainLedgers
      : domainLedgers.filter(
          (l) => `${l.mdLord.toLowerCase()}_${l.adLord.toLowerCase()}` === selectedAdKey
        );

  const baselineMap = new Map<DomainId, number>();
  for (const b of houseStrength.domainBaseline7) {
    baselineMap.set(b.domainId, b.promiseScore);
  }

  const hasRealLedgers = scopedLedgers.length > 0;

  if (hasRealLedgers) {
    const monthMetaMap = new Map<
      string,
      { pdMap: Map<number, string> }
    >();
    const rawNodes: EventTreeNode[] = [];

    for (const ledger of scopedLedgers) {
      const domDef = LIFELINE_DOMAINS.find((d) => d.id === ledger.domainId);
      const domainName = domDef?.name || ledger.domainName;
      const domainShortLabel = domDef?.shortLabel || ledger.domainId;

      // Register processed PD spans into month slots even if a PD had 0 triggers
      for (const p of ledger.pdsProcessed) {
        const pdMonths = extractMonthKeysFromWindow(p.pdSpan, ledger.adSpan);
        for (const mk of pdMonths) {
          if (!monthMetaMap.has(mk)) monthMetaMap.set(mk, { pdMap: new Map() });
          monthMetaMap.get(mk)!.pdMap.set(p.pdIndex, `PD #${p.pdIndex} ${p.pdLord}`);
        }
      }

      // Sort triggers chronologically so we can detect scenario resolution arcs (Friction -> Supportive)
      const sortedTriggers = [...ledger.triggers].sort(
        (a, b) => a.dateWindow.localeCompare(b.dateWindow) || a.pdIndex - b.pdIndex
      );
      const lastSentimentByScenario = new Map<string, TreeSentiment>();

      for (const tr of sortedTriggers) {
        const sentiment = polarityToSentiment(tr.polarity);
        const prevSentiment = lastSentimentByScenario.get(tr.scenarioId);
        let transitionTag: string | null = null;
        if (prevSentiment === 'caution' && sentiment === 'positive') {
          transitionTag = 'Friction resolved -> Growth';
        } else if (prevSentiment === 'positive' && sentiment === 'caution') {
          transitionTag = 'Momentum paused -> Caution';
        } else if (prevSentiment === 'caution' && sentiment === 'caution') {
          transitionTag = 'Persistent caution watch';
        } else if (prevSentiment === 'positive' && sentiment === 'positive') {
          transitionTag = 'Sustained advance';
        }
        lastSentimentByScenario.set(tr.scenarioId, sentiment);

        const monthKeys = extractMonthKeysFromWindow(tr.dateWindow, ledger.adSpan);
        const primaryMonthKey = monthKeys[0] || 'unknown';
        const { fullLabel } = formatMonthKey(primaryMonthKey);

        for (const mk of monthKeys) {
          if (!monthMetaMap.has(mk)) monthMetaMap.set(mk, { pdMap: new Map() });
          monthMetaMap.get(mk)!.pdMap.set(tr.pdIndex, `PD #${tr.pdIndex} ${tr.pdLord}`);
        }

        const baseNote = distillPreciseTreeNote(tr, sentiment);
        const finalNote =
          transitionTag === 'Friction resolved -> Growth' && !/resolv/i.test(baseNote)
            ? `${baseNote} (Resolved)`
            : baseNote;

        rawNodes.push({
          id: `${ledger.mdLord}_${ledger.adLord}_${ledger.domainId}_${tr.triggerId}`,
          triggerId: tr.triggerId,
          domainId: ledger.domainId,
          domainName,
          domainShortLabel,
          mdLord: ledger.mdLord,
          adLord: ledger.adLord,
          pdIndex: tr.pdIndex,
          pdLord: tr.pdLord,
          pdLabel: `PD #${tr.pdIndex} ${tr.pdLord}`,
          monthKey: primaryMonthKey,
          monthLabel: fullLabel,
          dateWindow: tr.dateWindow,
          sentiment,
          polarity: tr.polarity,
          treeNote: finalNote,
          transitionTag,
          primaryTrigger: tr.primaryTrigger,
          lunarContext: tr.lunarContext,
          scenarioId: tr.scenarioId,
          corridorId: tr.corridorId,
          eventDescription: tr.eventDescription,
        });
      }
    }

    const sortedMonthKeys = Array.from(monthMetaMap.keys())
      .filter((k) => k !== 'unknown')
      .sort();

    const months: TreeMonthSlot[] = sortedMonthKeys.map((mk) => {
      const pdMap = monthMetaMap.get(mk)!.pdMap;
      const sortedPds = Array.from(pdMap.entries()).sort((a, b) => a[0] - b[0]);
      const { shortLabel, fullLabel } = formatMonthKey(mk);
      const pdLabels = sortedPds.map(([, lbl]) => lbl);
      return {
        monthKey: mk,
        shortLabel,
        fullLabel,
        pdLabels,
        pdIndices: sortedPds.map(([idx]) => idx),
        primaryPdLabel: pdLabels.join(' / ') || 'Active PD',
      };
    });

    const domains: DomainTreeBranch[] = LIFELINE_DOMAINS.map((dom) => {
      const domNodes = rawNodes
        .filter((n) => n.domainId === dom.id)
        .sort(
          (a, b) =>
            a.monthKey.localeCompare(b.monthKey) ||
            a.pdIndex - b.pdIndex ||
            a.dateWindow.localeCompare(b.dateWindow)
        );
      const ledgerExists = scopedLedgers.some((l) => l.domainId === dom.id);
      return {
        domainId: dom.id,
        domainName: dom.name,
        shortLabel: dom.shortLabel,
        baselineScore: baselineMap.get(dom.id) ?? 50,
        ledgerLoaded: ledgerExists,
        positiveCount: domNodes.filter((n) => n.sentiment === 'positive').length,
        neutralCount: domNodes.filter((n) => n.sentiment === 'neutral').length,
        cautionCount: domNodes.filter((n) => n.sentiment === 'caution').length,
        nodes: domNodes,
      };
    });

    return {
      personId,
      adWindows: Array.from(adWindowMap.values()),
      months,
      domains,
      allNodes: rawNodes,
      hasRealLedgers: true,
      totalPositive: rawNodes.filter((n) => n.sentiment === 'positive').length,
      totalNeutral: rawNodes.filter((n) => n.sentiment === 'neutral').length,
      totalCaution: rawNodes.filter((n) => n.sentiment === 'caution').length,
    };
  }

  // Structural fallback when 0 Event Ledgers exist yet:
  // Build structural Domain & PD/Month skeleton purely from real Layer 1 Dasha Tree (zero fake events)
  const defaultMd = dashaTree.mahadashas[3] || dashaTree.mahadashas[0];
  const defaultAd = defaultMd?.ads[6] || defaultMd?.ads[0];
  const pds = defaultAd?.pds || [];

  const monthMetaMap = new Map<string, Map<number, string>>();
  for (const pd of pds) {
    const keys = extractMonthKeysFromWindow(`${pd.startDate}..${pd.endDate}`);
    for (const mk of keys) {
      if (!monthMetaMap.has(mk)) monthMetaMap.set(mk, new Map());
      monthMetaMap.get(mk)!.set(pd.index, `PD #${pd.index} ${pd.pdLord}`);
    }
  }

  const months: TreeMonthSlot[] = Array.from(monthMetaMap.keys())
    .sort()
    .slice(0, 15)
    .map((mk) => {
      const pdMap = monthMetaMap.get(mk)!;
      const sortedPds = Array.from(pdMap.entries()).sort((a, b) => a[0] - b[0]);
      const { shortLabel, fullLabel } = formatMonthKey(mk);
      const pdLabels = sortedPds.map(([, lbl]) => lbl);
      return {
        monthKey: mk,
        shortLabel,
        fullLabel,
        pdLabels,
        pdIndices: sortedPds.map(([idx]) => idx),
        primaryPdLabel: pdLabels.join(' / ') || 'PD Window',
      };
    });

  const domains: DomainTreeBranch[] = LIFELINE_DOMAINS.map((dom) => ({
    domainId: dom.id,
    domainName: dom.name,
    shortLabel: dom.shortLabel,
    baselineScore: baselineMap.get(dom.id) ?? 50,
    ledgerLoaded: false,
    positiveCount: 0,
    neutralCount: 0,
    cautionCount: 0,
    nodes: [],
  }));

  return {
    personId,
    adWindows: defaultMd && defaultAd
      ? [
          {
            key: `${defaultMd.mdLord.toLowerCase()}_${defaultAd.adLord.toLowerCase()}`,
            label: `${defaultMd.mdLord} > ${defaultAd.adLord} AD (Structural)`,
            mdLord: defaultMd.mdLord,
            adLord: defaultAd.adLord,
            span: `${defaultAd.startDate}..${defaultAd.endDate}`,
          },
        ]
      : [],
    months,
    domains,
    allNodes: [],
    hasRealLedgers: false,
    totalPositive: 0,
    totalNeutral: 0,
    totalCaution: 0,
  };
}
