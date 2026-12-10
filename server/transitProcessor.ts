import fs from 'fs';
import path from 'path';

const SAMPLE_TRANSIT_PATH = path.resolve(
  process.cwd(),
  'public/assets/aistudio/Paste_December_10__2026_-_12_39PM_0fb06e61'
);

const MONTH_NAMES = [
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

export interface TransitChunkSpec {
  chunkIndex: number;
  fromIso: string;
  toIso: string;
  fromLabel: string;
  toLabel: string;
  monthsSpan: number;
}

function parseIsoDate(iso: string): Date {
  const m = iso.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) {
    throw new Error(`Invalid ISO date "${iso}". Expected YYYY-MM-DD.`);
  }
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

function formatIsoDate(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatMonthYearLabel(d: Date): string {
  return `${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/**
 * Splits a multi-year date span (e.g., a 3.5-year Antardasha) into sequential chunks
 * of at most `maxMonths` (capped at 12) so upstream Transit REST calls never truncate.
 */
export function sliceDateRangeIntoChunks(
  startDateIso: string,
  endDateIso: string,
  maxMonths = 12
): TransitChunkSpec[] {
  const cap = Math.min(12, Math.max(1, Math.floor(maxMonths)));
  const start = parseIsoDate(startDateIso);
  const end = parseIsoDate(endDateIso);
  if (end.getTime() < start.getTime()) {
    throw new Error(`Transit end date (${endDateIso}) must be on or after start date (${startDateIso}).`);
  }

  const chunks: TransitChunkSpec[] = [];
  let cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));
  let idx = 1;

  while (cursor.getTime() <= end.getTime()) {
    // End of `cap` calendar months window (last day of month `cursorMonth + cap - 1`)
    const windowEndCandidate = new Date(
      Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + cap, 0)
    );
    const chunkEnd = windowEndCandidate.getTime() < end.getTime() ? windowEndCandidate : end;

    const monthsSpan =
      (chunkEnd.getUTCFullYear() - cursor.getUTCFullYear()) * 12 +
      (chunkEnd.getUTCMonth() - cursor.getUTCMonth()) +
      1;

    chunks.push({
      chunkIndex: idx++,
      fromIso: formatIsoDate(cursor),
      toIso: formatIsoDate(chunkEnd),
      fromLabel: formatMonthYearLabel(cursor),
      toLabel: formatMonthYearLabel(chunkEnd),
      monthsSpan,
    });

    // Advance to the 1st of the next month after chunkEnd
    cursor = new Date(Date.UTC(chunkEnd.getUTCFullYear(), chunkEnd.getUTCMonth() + 1, 1));
    if (chunks.length > 24) {
      throw new Error('Transit range exceeds 24 chunks; select a narrower AD/date window.');
    }
  }

  return chunks;
}

export interface StrippedTransitResult {
  cleanedText: string;
  rawBytes: number;
  noMoonBytes: number;
  compressionRatioPercent: number;
  monthsFound: string[];
}

/**
 * Strips all high-volume Lunar/Moon transit lines ([LUNAR] blocks, PAR Moon<->...,
 * Moon snapshots, MoonSit tails, MoonStar/Moon7thAsp in Gates, and Moon-only trigger notes)
 * so multi-year AD macro transits stay well within LLM prompt boundaries.
 */
export function stripMoonFromTransitDump(rawText: string): StrippedTransitResult {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  const monthsFound: string[] = [];

  let inLunarBlock = false;

  for (const line of lines) {
    const trimmed = line.trim();

    const monthHeader = trimmed.match(/^===\s*MONTH\s+\d+\s+OF\s+\d+:\s*([A-Za-z]+\s+\d{4})\s*\(/i);
    if (monthHeader) {
      monthsFound.push(monthHeader[1]);
      inLunarBlock = false;
      out.push(line);
      continue;
    }

    if (trimmed === '[LUNAR]') {
      inLunarBlock = true;
      continue;
    }

    // Any new bracketed section ends [LUNAR]
    if (inLunarBlock) {
      if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
        inLunarBlock = false;
      } else {
        continue;
      }
    }

    // Strip Moon from Window Start/End Snapshots & Ingresses
    if (/^\s*Moon\s*\|/i.test(line) || /^\s*Moon:/i.test(line)) {
      continue;
    }

    // Strip pure Moon Parivartana events
    if (/^PAR\s+Moon<->/i.test(trimmed) || /PAR:\s*Moon<->/i.test(trimmed)) {
      continue;
    }

    // Strip pure Moon Gate lines from [TRIGGER WINDOWS] (they belong to PD-with-Moon pass)
    if (/\|\s*GATE\s+G[123]:\s*Moon\b/i.test(trimmed)) {
      continue;
    }

    // Strip |MoonSit:... from [HOUSE MAP]
    if (trimmed.startsWith('L') && trimmed.includes('|MoonSit:')) {
      out.push(line.replace(/\|MoonSit:[^|\n]*/g, ''));
      continue;
    }

    // Strip MoonStar / Moon7thAsp from [AD CHAMBER/GATES] while keeping G1/G2/G3 Nakshatra + Grahas
    if (/^G[123]\s*\|/.test(trimmed)) {
      const cleanedGate = line
        .replace(/\|\s*MoonStar:[^|]*/g, '')
        .replace(/\|\s*Moon7thAsp:[^|]*/g, '')
        .replace(/\s+\|\s+\|/g, ' |')
        .trimEnd();
      out.push(cleanedGate);
      continue;
    }

    // Strip Moon(...) trailing context inside non-Moon [TRIGGER WINDOWS] (SD, INGRESS, STA)
    if (trimmed.includes('| Moon:') || trimmed.includes('| Moon(start):')) {
      const idx = line.search(/\|\s*Moon(?:\(start\))?:/);
      if (idx > 0) {
        out.push(line.slice(0, idx).trimEnd());
        continue;
      }
    }

    out.push(line);
  }

  const cleanedText = out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const rawBytes = Buffer.byteLength(rawText, 'utf8');
  const noMoonBytes = Buffer.byteLength(cleanedText, 'utf8');
  const compressionRatioPercent =
    rawBytes > 0 ? Math.round(((rawBytes - noMoonBytes) / rawBytes) * 100) : 0;

  return {
    cleanedText,
    rawBytes,
    noMoonBytes,
    compressionRatioPercent,
    monthsFound,
  };
}

interface ParsedMonthSection {
  headerLine: string;
  monthLabel: string;
  startDate: string;
  endDate: string;
  body: string;
}

function splitMonthlySections(rawText: string): {
  preamble: string;
  months: ParsedMonthSection[];
} {
  const normalized = rawText.replace(/\r\n/g, '\n');
  const monthRegex = /^===\s*MONTH\s+\d+\s+OF\s+\d+:\s*([A-Za-z]+\s+\d{4})\s*\((\d{4}-\d{2}-\d{2})\.\.(\d{4}-\d{2}-\d{2})\)\s*===$/gm;

  const matches: Array<{
    index: number;
    headerLine: string;
    monthLabel: string;
    startDate: string;
    endDate: string;
  }> = [];

  let m: RegExpExecArray | null;
  while ((m = monthRegex.exec(normalized)) !== null) {
    matches.push({
      index: m.index,
      headerLine: m[0],
      monthLabel: m[1],
      startDate: m[2],
      endDate: m[3],
    });
  }

  if (matches.length === 0) {
    return { preamble: normalized, months: [] };
  }

  const preamble = normalized.slice(0, matches[0].index).trim();
  const months: ParsedMonthSection[] = [];

  for (let i = 0; i < matches.length; i++) {
    const startIdx = matches[i].index + matches[i].headerLine.length;
    const endIdx = i + 1 < matches.length ? matches[i + 1].index : normalized.length;
    months.push({
      headerLine: matches[i].headerLine,
      monthLabel: matches[i].monthLabel,
      startDate: matches[i].startDate,
      endDate: matches[i].endDate,
      body: normalized.slice(startIdx, endIdx).trim(),
    });
  }

  return { preamble, months };
}

function lineOverlapsDateRange(line: string, pdStart: string, pdEnd: string): boolean {
  // Always keep section headers & non-dated structural lines
  if (
    line.startsWith('[') ||
    line.startsWith('ADCHAMBER:') ||
    line.startsWith('G1 ') ||
    line.startsWith('G2 ') ||
    line.startsWith('G3 ') ||
    line.startsWith('Prior3d:') ||
    line.startsWith('===') ||
    /^L\d+\/M\d+\s/.test(line)
  ) {
    return true;
  }

  // Extract YYYY-MM-DD dates from line
  const dates = line.match(/\d{4}-\d{2}-\d{2}/g);
  if (!dates || dates.length === 0) {
    return true;
  }

  // Check if any date on the line falls within [pdStart, pdEnd], or if a span [first..last] overlaps [pdStart, pdEnd]
  const sorted = [...dates].sort();
  const minD = sorted[0];
  const maxD = sorted[sorted.length - 1];
  return maxD >= pdStart && minD <= pdEnd;
}

/**
 * Extracts a concise, high-signal transit slice strictly overlapping a single PD's date window
 * (`pdStartDate..pdEndDate`), preserving FULL [LUNAR], PAR Moon<->..., G1-G3 Gate hits, and
 * [TRIGGER WINDOWS] when `includeMoon` is true.
 */
export function extractPdTransitSlice(
  rawText: string,
  pdStartDate: string,
  pdEndDate: string,
  includeMoon = true
): {
  sliceText: string;
  overlappingMonths: string[];
  bytes: number;
} {
  const source = includeMoon ? rawText : stripMoonFromTransitDump(rawText).cleanedText;
  const { preamble, months } = splitMonthlySections(source);

  const overlapping = months.filter(
    (mo) => mo.endDate >= pdStartDate && mo.startDate <= pdEndDate
  );

  // Extract concise header from preamble
  const preambleLines = preamble.split('\n');
  const compactPreamble = preambleLines
    .filter((l) => {
      const t = l.trim();
      return (
        t.startsWith('[TRANSIT DUMP HEADER]') ||
        t.startsWith('TransitWindow:') ||
        t.startsWith('CoordinateAnchor:') ||
        t.startsWith('Notation:')
      );
    })
    .join('\n');

  if (overlapping.length === 0) {
    const fallback = `${compactPreamble}\n\n[NO TRANSIT DATA OVERLAPPING ${pdStartDate}..${pdEndDate} IN UPLOADED TRANSIT BUNDLE]`;
    return {
      sliceText: fallback,
      overlappingMonths: [],
      bytes: Buffer.byteLength(fallback, 'utf8'),
    };
  }

  const sections: string[] = [];
  if (compactPreamble) sections.push(compactPreamble);

  for (const mo of overlapping) {
    const bodyLines = mo.body.split('\n');
    const filteredLines: string[] = [];
    let currentSection = '';

    for (const rawLine of bodyLines) {
      const trimmed = rawLine.trim();
      if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
        currentSection = trimmed;
        filteredLines.push(rawLine);
        continue;
      }

      // Inside [SLOW PLANETS], [DOUBLE TRANSIT], [FAST PLANETS], [AD CHAMBER/GATES], [ACTIVE DASHA-BHUKTI]
      // keep all lines for macro context; inside [EVENTS], [LUNAR], [TRIGGER WINDOWS] filter to PD dates
      if (
        currentSection === '[EVENTS]' ||
        currentSection === '[LUNAR]' ||
        currentSection === '[TRIGGER WINDOWS]'
      ) {
        if (lineOverlapsDateRange(trimmed, pdStartDate, pdEndDate)) {
          filteredLines.push(rawLine);
        }
      } else {
        filteredLines.push(rawLine);
      }
    }

    sections.push(`${mo.headerLine}\n${filteredLines.join('\n')}`);
  }

  const sliceText = sections.join('\n\n').trim();
  return {
    sliceText,
    overlappingMonths: overlapping.map((m) => m.monthLabel),
    bytes: Buffer.byteLength(sliceText, 'utf8'),
  };
}

export function mergeTransitChunks(chunks: string[]): string {
  const cleaned = chunks.map((c) => c.trim()).filter(Boolean);
  if (cleaned.length === 0) return '';
  if (cleaned.length === 1) return cleaned[0];

  // Keep full preamble from first chunk, then append monthly blocks from subsequent chunks
  const first = cleaned[0];
  const restParts = cleaned.slice(1).map((chunk) => {
    const idx = chunk.search(/^===\s*MONTH\s+\d+\s+OF\s+\d+:/m);
    return idx >= 0 ? chunk.slice(idx).trim() : chunk;
  });

  return [first, ...restParts].join('\n\n');
}

export function readSampleTransitDump(): string {
  if (!fs.existsSync(SAMPLE_TRANSIT_PATH)) {
    throw new Error('Attached sample transit dump file was not found in workspace assets.');
  }
  return fs.readFileSync(SAMPLE_TRANSIT_PATH, 'utf8');
}
