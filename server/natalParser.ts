import type {
  AgeBracket,
  AshtakavargaAndBalasArtifact,
  DashaMasterTreeArtifact,
  DomainBaselinePromise,
  DomainId,
  GrahaPlacement,
  HouseEntry,
  HouseStrengthAndStarsArtifact,
  MdNode,
  NatalCoreArtifact,
  VargaBodyPlacement,
  VargaChartEntry,
  VargasCatalogArtifact,
} from '../src/shared/lifeline.ts';

interface SignInfo {
  number: number;
  english: string;
  sanskrit: string;
}

const SIGNS: SignInfo[] = [
  { number: 1, english: 'Aries', sanskrit: 'Mesham' },
  { number: 2, english: 'Taurus', sanskrit: 'Rishabam' },
  { number: 3, english: 'Gemini', sanskrit: 'Mithunam' },
  { number: 4, english: 'Cancer', sanskrit: 'Katakam' },
  { number: 5, english: 'Leo', sanskrit: 'Simham' },
  { number: 6, english: 'Virgo', sanskrit: 'Kanni' },
  { number: 7, english: 'Libra', sanskrit: 'Thulaam' },
  { number: 8, english: 'Scorpio', sanskrit: 'Vrischigam' },
  { number: 9, english: 'Sagittarius', sanskrit: 'Dhanus' },
  { number: 10, english: 'Capricorn', sanskrit: 'Makaram' },
  { number: 11, english: 'Aquarius', sanskrit: 'Kumbam' },
  { number: 12, english: 'Pisces', sanskrit: 'Meenam' },
];

const NAKSHATRAS: Array<{ name: string; lord: string }> = [
  { name: 'Ashwini', lord: 'Ketu' },
  { name: 'Bharani', lord: 'Venus' },
  { name: 'Krittika', lord: 'Sun' },
  { name: 'Rohini', lord: 'Moon' },
  { name: 'Mrigashira', lord: 'Mars' },
  { name: 'Ardra', lord: 'Rahu' },
  { name: 'Punarvasu', lord: 'Jupiter' },
  { name: 'Pushya', lord: 'Saturn' },
  { name: 'Ashlesha', lord: 'Mercury' },
  { name: 'Magha', lord: 'Ketu' },
  { name: 'Purva Phalguni', lord: 'Venus' },
  { name: 'Uttara Phalguni', lord: 'Sun' },
  { name: 'Hasta', lord: 'Moon' },
  { name: 'Chitra', lord: 'Mars' },
  { name: 'Swati', lord: 'Rahu' },
  { name: 'Vishakha', lord: 'Jupiter' },
  { name: 'Anuradha', lord: 'Saturn' },
  { name: 'Jyeshtha', lord: 'Mercury' },
  { name: 'Mula', lord: 'Ketu' },
  { name: 'Purva Ashadha', lord: 'Venus' },
  { name: 'Uttara Ashadha', lord: 'Sun' },
  { name: 'Shravana', lord: 'Moon' },
  { name: 'Dhanishta', lord: 'Mars' },
  { name: 'Shatabhisha', lord: 'Rahu' },
  { name: 'Purva Bhadrapada', lord: 'Jupiter' },
  { name: 'Uttara Bhadrapada', lord: 'Saturn' },
  { name: 'Revati', lord: 'Mercury' },
];

const VARGA_NAMES: Record<number, string> = {
  1: 'RASHI',
  2: 'HORA',
  3: 'DREKKANA',
  4: 'CHATURTHAMSA',
  5: 'PANCHAMSA',
  6: 'SHASHTAMSA',
  7: 'SAPTAMSA',
  8: 'ASHTAMSA',
  9: 'NAVAMSA',
  10: 'DASAMSA',
  11: 'EKADASAMSA',
  12: 'DWADASAMSA',
  13: 'TRAYODASAMSA',
  14: 'CHATURDASAMSA',
  15: 'PANCHADASAMSA',
  16: 'SHODASAMSA',
  17: 'SAPTADASAMSA',
  18: 'ASHTADASAMSA',
  19: 'EKONAVIMSAMSA',
  20: 'VIMSAMSA',
  21: 'EKAVIMSAMSA',
  22: 'DWAVIMSAMSA',
  23: 'TRAYOVIMSAMSA',
  24: 'CHATURVIMSAMSA',
  25: 'PANCHAVIMSAMSA',
  26: 'SHADVIMSAMSA',
  27: 'NAKSHATRAMSA',
  28: 'ASHTAVIMSAMSA',
  29: 'EKONATRIMSAMSA',
  30: 'TRIMSAMSA',
  31: 'EKATRIMSAMSA',
  32: 'DWATRIMSAMSA',
  33: 'TRAYOTRIMSAMSA',
  34: 'CHATURTRIMSAMSA',
  35: 'PANCHATRIMSAMSA',
  36: 'SHATTRIMSAMSA',
  37: 'SAPTATRIMSAMSA',
  38: 'ASHTATRIMSAMSA',
  39: 'EKONACHATVARIMSAMSA',
  40: 'KHAVEDAMSA',
  41: 'EKACHATVARIMSAMSA',
  42: 'DWICHATVARIMSAMSA',
  43: 'TRICHATVARIMSAMSA',
  44: 'CHATUCHATVARIMSAMSA',
  45: 'AKSHAVEDAMSA',
  46: 'SHATCHATVARIMSAMSA',
  47: 'SAPTACHATVARIMSAMSA',
  48: 'ASHTACHATVARIMSAMSA',
  49: 'EKONAPANCHASATAMSA',
  50: 'PANCHASATAMSA',
  54: 'CHATUSPANCHASATAMSA',
  60: 'SHASHTIAMSA',
  64: 'CHATUSHASHTIAMSA',
  72: 'DWISAPTATIAMSA',
  81: 'NAVA-NAVAMSA',
  84: 'CHATORASITIAMSA',
  96: 'SHADNAVATIAMSA',
  100: 'SATAMSA',
  108: 'ASHTOTTARAMSA',
  120: 'DWADASADASAMSA',
  132: 'DWATRIMSATSATAMSA',
  144: 'DWADASA-DWADASAMSA',
};

function findSign(label: string): SignInfo {
  const lower = label.toLowerCase();
  for (const s of SIGNS) {
    if (lower.includes(s.english.toLowerCase()) || lower.includes(s.sanskrit.toLowerCase())) {
      return s;
    }
  }
  return SIGNS[0];
}

function parseDmsToDecimal(dms: string): number {
  const m = dms.match(/(\d+)\s*°\s*(\d+)\s*'\s*(\d+)/);
  if (!m) return 0;
  const deg = Number(m[1]);
  const min = Number(m[2]);
  const sec = Number(m[3]);
  return Number((deg + min / 60 + sec / 3600).toFixed(6));
}

function formatDecimalToDms(degInSign: number): string {
  const normalized = ((degInSign % 30) + 30) % 30;
  const totalSec = Math.round(normalized * 3600);
  const d = Math.floor(totalSec / 3600) % 30;
  const rem = totalSec % 3600;
  const m = Math.floor(rem / 60);
  const s = rem % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d)}° ${pad(m)}' ${pad(s)}"`;
}

function nakshatraFromLongitude(absLon: number): { nakshatra: string; pada: number; lord: string } {
  const lon = ((absLon % 360) + 360) % 360;
  const nakSpan = 360 / 27;
  const idx = Math.min(26, Math.floor(lon / nakSpan));
  const remInNak = lon - idx * nakSpan;
  const pada = Math.min(4, Math.floor((remInNak / nakSpan) * 4) + 1);
  return {
    nakshatra: NAKSHATRAS[idx].name,
    pada,
    lord: NAKSHATRAS[idx].lord,
  };
}

function extractSections(rawText: string): Record<string, string[]> {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const sections: Record<string, string[]> = { HEADER: [] };
  let current = 'HEADER';

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('[') && trimmed.endsWith(']') && !trimmed.startsWith('[VARGA ')) {
      current = trimmed.slice(1, -1);
      if (!sections[current]) sections[current] = [];
      continue;
    }
    if (!sections[current]) sections[current] = [];
    sections[current].push(trimmed);
  }
  return sections;
}

function computeZodiacalVargaChart(
  division: number,
  name: string,
  d1LagnaAbsLon: number,
  d1Bodies: Array<{ body: string; absLongitude: number; retrograde: boolean }>
): VargaChartEntry {
  const lagnaVargaLon = (d1LagnaAbsLon * division) % 360;
  const lagnaSignIdx = Math.floor(lagnaVargaLon / 30) % 12;
  const lagnaSign = SIGNS[lagnaSignIdx];
  const lagnaDegInSign = lagnaVargaLon % 30;
  const lagnaNak = nakshatraFromLongitude(lagnaVargaLon);

  const bodies: VargaBodyPlacement[] = d1Bodies.map((b) => {
    const vLon = (b.absLongitude * division) % 360;
    const sIdx = Math.floor(vLon / 30) % 12;
    const signInfo = SIGNS[sIdx];
    const house = ((signInfo.number - lagnaSign.number + 12) % 12) + 1;
    const nak = nakshatraFromLongitude(vLon);
    return {
      body: b.body,
      sign: signInfo.english,
      signSanskrit: signInfo.sanskrit,
      signNumber: signInfo.number,
      houseFromVargaLagna: house,
      degree: formatDecimalToDms(vLon % 30),
      absLongitude: Number(vLon.toFixed(6)),
      nakshatra: nak.nakshatra,
      pada: nak.pada,
      retrograde: b.retrograde,
    };
  });

  return {
    code: `D${division}`,
    division,
    name,
    source: 'COMPUTED_D1_ZODIACAL',
    lagna: {
      sign: lagnaSign.english,
      signSanskrit: lagnaSign.sanskrit,
      signNumber: lagnaSign.number,
      degree: formatDecimalToDms(lagnaDegInSign),
      absLongitude: Number(lagnaVargaLon.toFixed(6)),
      nakshatra: lagnaNak.nakshatra,
      pada: lagnaNak.pada,
    },
    bodies,
  };
}

export interface ParsedNatalBundle {
  natalCore: NatalCoreArtifact;
  houseStrengthAndStars: HouseStrengthAndStarsArtifact;
  ashtakavargaAndBalas: AshtakavargaAndBalasArtifact;
  dashaMasterTree: DashaMasterTreeArtifact;
  vargasCatalog: VargasCatalogArtifact;
}

export function parseNatalV1Dump(rawText: string, expectedPersonId?: string): ParsedNatalBundle {
  const sections = extractSections(rawText);
  const headerLines = sections['HEADER'] || [];
  const profileLines = sections['NATAL PROFILE IDENTIFIER — ZERO PII'] || [];

  let profileCode = expectedPersonId || 'UNKNOWN';
  let identityFieldsIncluded = 'NONE';
  let birthLagnaLine = '';
  let birthRashiLine = '';
  let birthStarLine = '';
  let calcBasisLine = '';
  let schemaVersion = 'NATAL_V1';

  for (const l of headerLines) {
    const m = l.match(/Schema:\s*([A-Za-z0-9_-]+)/);
    if (m) schemaVersion = m[1];
  }

  for (const l of profileLines) {
    if (l.startsWith('ProfileCode:')) profileCode = l.split(':').slice(1).join(':').trim();
    else if (l.startsWith('IdentityFieldsIncluded:'))
      identityFieldsIncluded = l.split(':').slice(1).join(':').trim();
    else if (l.startsWith('BirthLagna:')) birthLagnaLine = l;
    else if (l.startsWith('BirthRashi')) birthRashiLine = l;
    else if (l.startsWith('BirthStar')) birthStarLine = l;
    else if (l.startsWith('CalculationBasis:')) calcBasisLine = l;
  }

  // Birth Lagna
  const lagnaSign = findSign(birthLagnaLine);
  const lagnaDegMatch = birthLagnaLine.match(/Deg:\s*([^|]+)/);
  const lagnaDegree = lagnaDegMatch ? lagnaDegMatch[1].trim() : `00° 00' 00"`;
  const lagnaAbsLon = (lagnaSign.number - 1) * 30 + parseDmsToDecimal(lagnaDegree);
  const lagnaNakParts = birthLagnaLine.split('|').pop()?.trim() || '';
  const lagnaNakMatch = lagnaNakParts.match(/^(.+?)\s+P(\d)$/);
  const lagnaNakInfo = nakshatraFromLongitude(lagnaAbsLon);

  // Birth Rashi
  const rashiSign = findSign(birthRashiLine);

  // Birth Star
  const starMatch = birthStarLine.match(/BirthStar.*?:\s*([^(]+)\(Lord:\s*([^)]+)\)\s*\|\s*Pada:\s*(\d+)/);
  const birthStar = {
    nakshatra: starMatch ? starMatch[1].trim() : lagnaNakInfo.nakshatra,
    lord: starMatch ? starMatch[2].trim() : lagnaNakInfo.lord,
    pada: starMatch ? Number(starMatch[3]) : lagnaNakInfo.pada,
  };

  // Calculation Basis
  const extractBasis = (key: string) => {
    const m = calcBasisLine.match(new RegExp(`${key}=([^|]+)`));
    return m ? m[1].trim() : '';
  };

  // Birth Dasha Balance
  const dashaBalLines = sections['BIRTH DASHA BALANCE'] || [];
  let startingMahadashaLord = '';
  let remainingBalanceText = '';
  for (const l of dashaBalLines) {
    if (l.startsWith('StartingMahadashaLordAtBirth:'))
      startingMahadashaLord = l.split(':').slice(1).join(':').trim();
    else if (l.startsWith('RemainingBalanceAtBirth:'))
      remainingBalanceText = l.split(':').slice(1).join(':').trim();
  }

  // Lordships
  const lordships: Record<string, { ownsL: string[]; ownsM: string[] }> = {};
  const lordshipText = (sections['LORDSHIPS'] || []).join(' ');
  for (const segment of lordshipText.split('|')) {
    const m = segment.trim().match(/^([A-Za-z]+):\s*owns\s*([^(]+)\(([^)]+)\)/);
    if (m) {
      lordships[m[1].trim()] = {
        ownsL: m[2]
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        ownsM: m[3]
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      };
    }
  }

  // D1 Rashi Chart & Bhava Chalit
  const d1Section = sections['D1 RASHI CHART & BHAVA CHALIT'] || [];
  const bodies: GrahaPlacement[] = [];
  for (const line of d1Section) {
    if (line.startsWith('Bodies:')) continue;
    const parts = line.split('|').map((p) => p.trim());
    if (parts.length < 4) continue;
    const body = parts[0];
    const signToken = parts.find((p) => p.startsWith('Sign:')) || '';
    const signInfo = findSign(signToken);
    const houseToken = parts.find((p) => /^L\d+/.test(p)) || '';
    const lMatch = houseToken.match(/L(\d+)/);
    const mMatch = houseToken.match(/M(\d+)/);
    const bcMatch = houseToken.match(/BC(\d+)/);
    const degToken = parts.find((p) => p.startsWith('Deg:')) || '';
    const degree = degToken.replace('Deg:', '').trim();
    const absLongitude = (signInfo.number - 1) * 30 + parseDmsToDecimal(degree);
    const nakToken = parts.find((p) => p.startsWith('Nakshatra:')) || '';
    const nakMatch = nakToken.replace('Nakshatra:', '').trim().match(/^(.+?)\s+P(\d)$/);
    const fallbackNak = nakshatraFromLongitude(absLongitude);

    const ownsToken = parts.find((p) => p.startsWith('Owns:')) || '';
    const owns = ownsToken
      ? ownsToken
          .replace('Owns:', '')
          .split(',')
          .map((s) => s.trim())
          .filter((s) => s && s !== 'Node')
      : [];

    const natToken = parts.find((p) => p.startsWith('Nat:')) || '';
    const nature = natToken.replace('Nat:', '').trim();

    const dignityWords = ['Exalted', 'Debilitated', 'Own', 'Friend', 'Neutral', 'Enemy'];
    const dignity = parts.find((p) => dignityWords.includes(p)) || '';

    const retrograde = parts.includes('R');
    const combToken = parts.find((p) => p.startsWith('Comb')) || '';
    const combust = Boolean(combToken);
    const combOrbMatch = combToken.match(/\(([^)]+)\)/);

    const nbToken = parts.find((p) => p.startsWith('NB')) || null;
    const savBavToken = parts.find((p) => p.startsWith('SAV:')) || '';
    const savM = savBavToken.match(/SAV:(\d+)/);
    const bavM = savBavToken.match(/BAV:(\d+)/);

    const conjToken = parts.find((p) => p.startsWith('Conj:')) || '';
    const aspLToken = parts.find((p) => p.startsWith('AspectsL:')) || '';
    const aspByToken = parts.find((p) => p.startsWith('AspectedBy:')) || '';
    const avasthaToken = parts.find((p) => p.startsWith('Avastha:')) || '';

    bodies.push({
      body,
      sign: signInfo.english,
      signSanskrit: signInfo.sanskrit,
      signNumber: signInfo.number,
      housesLabel: houseToken,
      houseL: lMatch ? Number(lMatch[1]) : null,
      houseM: mMatch ? Number(mMatch[1]) : null,
      houseBC: bcMatch ? Number(bcMatch[1]) : null,
      degree,
      absLongitude: Number(absLongitude.toFixed(6)),
      nakshatra: nakMatch ? nakMatch[1].trim() : fallbackNak.nakshatra,
      pada: nakMatch ? Number(nakMatch[2]) : fallbackNak.pada,
      owns,
      nature,
      dignity,
      retrograde,
      combust,
      combustOrb: combOrbMatch ? combOrbMatch[1] : null,
      neechaBhanga: nbToken,
      sav: savM ? Number(savM[1]) : null,
      bav: bavM ? Number(bavM[1]) : null,
      conjunct: conjToken
        ? conjToken
            .replace('Conj:', '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
      aspectsL: aspLToken
        ? aspLToken
            .replace('AspectsL:', '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
      aspectedBy: aspByToken
        ? aspByToken
            .replace('AspectedBy:', '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : [],
      avastha: avasthaToken.replace('Avastha:', '').trim(),
    });
  }

  const natalCore: NatalCoreArtifact = {
    profileCode,
    piiIncluded: false,
    identityFieldsIncluded,
    schemaVersion,
    birthLagna: {
      sign: lagnaSign.english,
      signSanskrit: lagnaSign.sanskrit,
      signNumber: lagnaSign.number,
      degree: lagnaDegree,
      absLongitude: Number(lagnaAbsLon.toFixed(6)),
      nakshatra: lagnaNakMatch ? lagnaNakMatch[1].trim() : lagnaNakInfo.nakshatra,
      pada: lagnaNakMatch ? Number(lagnaNakMatch[2]) : lagnaNakInfo.pada,
    },
    birthRashi: {
      sign: rashiSign.english,
      signSanskrit: rashiSign.sanskrit,
      signNumber: rashiSign.number,
    },
    birthStar,
    calculationBasis: {
      ayanamsa: extractBasis('Ayanamsa'),
      lunarNode: extractBasis('LunarNode'),
      dayBirth: extractBasis('DayBirth'),
      vara: extractBasis('Vara'),
      hora: extractBasis('Hora'),
    },
    birthDashaBalance: {
      startingMahadashaLord,
      remainingBalanceText,
    },
    lordships,
    bodies,
  };

  // Ashtakavarga & Balas
  const savByHouse: Record<string, number> = {};
  let savTotal = 337;
  const bavByPlanet: Record<string, { sum: number; houses: Record<string, number> }> = {};
  const sodhyaPindas: AshtakavargaAndBalasArtifact['sodhyaPindas'] = [];

  for (const line of sections['ASHTAKAVARGA: SAV, BAV & SODHYA PINDAS'] || []) {
    if (line.startsWith('SAV (')) {
      const sumM = line.match(/Sum=(\d+)/);
      if (sumM) savTotal = Number(sumM[1]);
      for (const part of line.split(':')[1]?.split('|') || []) {
        const hm = part.trim().match(/(L\d+)[^:]*:\s*(\d+)/);
        if (hm) savByHouse[hm[1]] = Number(hm[2]);
      }
    } else if (line.startsWith('BAV ')) {
      const hm = line.match(/^BAV\s+([^(]+)\([^)]*Sum=(\d+)\):\s*(.+)$/);
      if (hm) {
        const planet = hm[1].trim();
        const sum = Number(hm[2]);
        const houses: Record<string, number> = {};
        for (const seg of hm[3].split('|')) {
          const pm = seg.trim().match(/(L\d+):(\d+)/);
          if (pm) houses[pm[1]] = Number(pm[2]);
        }
        bavByPlanet[planet] = { sum, houses };
      }
    } else if (line.startsWith('Sodhya Pindas:')) {
      const bodyStr = line.replace('Sodhya Pindas:', '').trim();
      for (const seg of bodyStr.split('|')) {
        const sm = seg.trim().match(/^([A-Za-z]+):\s*Rasi=(\d+)\s*\+\s*Graha=(\d+)\s*=\s*Sodhya\s*(\d+)\s*\(([\d.]+)%\)/);
        if (sm) {
          sodhyaPindas.push({
            planet: sm[1],
            rasi: Number(sm[2]),
            graha: Number(sm[3]),
            sodhya: Number(sm[4]),
            percent: Number(sm[5]),
          });
        }
      }
    }
  }

  // Shadbala & Vimsopaka
  const shadbala: AshtakavargaAndBalasArtifact['shadbala'] = [];
  for (const line of sections['SHADBALA & VIMSOPAKA STRENGTHS'] || []) {
    const parts = line.split('|').map((s) => s.trim());
    const headM = parts[0]?.match(/^([A-Za-z]+):\s*Ratio\s*([\d.]+)\s*\(([^,]+),\s*([\d.]+)%\s*([^)]+)\)/);
    if (!headM) continue;
    const compToken = parts[1] || '';
    const components: Record<string, number> = {};
    for (const kv of compToken.split(',')) {
      const [k, v] = kv.split(':').map((s) => s.trim());
      if (k && v) components[k] = Number(v);
    }
    const ishtaToken = parts.find((p) => p.startsWith('Ishta:')) || '';
    const ishtaM = ishtaToken.match(/Ishta:([\d.]+),\s*Kashta:([\d.]+)/);
    const vimsToken = parts.find((p) => p.startsWith('Vimsopaka:')) || '';

    shadbala.push({
      planet: headM[1],
      ratio: Number(headM[2]),
      virupas: headM[3].trim(),
      percent: Number(headM[4]),
      strengthLabel: headM[5].trim(),
      components,
      ishta: ishtaM ? Number(ishtaM[1]) : 0,
      kashta: ishtaM ? Number(ishtaM[2]) : 0,
      vimsopaka: vimsToken.replace('Vimsopaka:', '').trim(),
    });
  }

  // Yogas & Doshas
  const rajaYogas: string[] = [];
  const generalYogas: string[] = [];
  const doshas: string[] = [];
  let yogaMode: 'raja' | 'general' | 'dosha' = 'raja';
  for (const line of sections['YOGAS & DOSHAS'] || []) {
    if (line.startsWith('Raja Yogas')) yogaMode = 'raja';
    else if (line.startsWith('General Yogas')) yogaMode = 'general';
    else if (line.startsWith('Doshas')) yogaMode = 'dosha';
    else if (line.startsWith('-')) {
      const val = line.replace(/^-\s*/, '').trim();
      if (yogaMode === 'raja') rajaYogas.push(val);
      else if (yogaMode === 'general') generalYogas.push(val);
      else doshas.push(val);
    }
  }

  // Jaimini
  const charaKarakas: Record<string, string> = {};
  let karakamsa = '';
  const arudhaPadas: Record<string, string> = {};
  const specialLagnas: Record<string, string> = {};

  for (const line of sections['JAIMINI KARAKAS, KARAKAMSA, ARUDHAS & SPECIAL LAGNAS'] || []) {
    if (line.startsWith('Chara Karakas')) {
      const rest = line.split(':').slice(1).join(':').trim();
      for (const seg of rest.split('|')) {
        const idx = seg.indexOf(':');
        if (idx > 0) charaKarakas[seg.slice(0, idx).trim()] = seg.slice(idx + 1).trim();
      }
    } else if (line.startsWith('Karakamsa')) {
      karakamsa = line.split(':').slice(1).join(':').trim();
    } else if (line.startsWith('Arudha Padas:')) {
      const rest = line.replace('Arudha Padas:', '').trim();
      for (const seg of rest.split('|')) {
        const eq = seg.indexOf('=');
        if (eq > 0) arudhaPadas[seg.slice(0, eq).trim()] = seg.slice(eq + 1).trim();
      }
    } else if (line.startsWith('Special Lagnas:')) {
      const rest = line.replace('Special Lagnas:', '').trim();
      for (const seg of rest.split('|')) {
        const eq = seg.indexOf('=');
        if (eq > 0) specialLagnas[seg.slice(0, eq).trim()] = seg.slice(eq + 1).trim();
      }
    }
  }

  const ashtakavargaAndBalas: AshtakavargaAndBalasArtifact = {
    profileCode,
    shadbala,
    savByHouse,
    savTotal,
    bavByPlanet,
    sodhyaPindas,
    yogasAndDoshas: { rajaYogas, generalYogas, doshas },
    jaimini: { charaKarakas, karakamsa, arudhaPadas, specialLagnas },
  };

  // Bhava Chalit Cusps with computed Nakshatra Padas
  const cuspMap: Record<number, HouseEntry['bhavaChalitCusp']> = {};
  const cuspText = (sections['SRIPATI BHAVA CHALIT CUSPS'] || []).join(' ');
  for (const seg of cuspText.split('|')) {
    const cm = seg.trim().match(/^BC(\d+):\s*(.+?)\s+(\d+\s*°\s*\d+\s*'\s*\d+")/);
    if (cm) {
      const num = Number(cm[1]);
      const signInfo = findSign(cm[2]);
      const degStr = cm[3].trim();
      const absLon = (signInfo.number - 1) * 30 + parseDmsToDecimal(degStr);
      const nak = nakshatraFromLongitude(absLon);
      cuspMap[num] = {
        degree: degStr,
        sign: signInfo.english,
        signSanskrit: signInfo.sanskrit,
        absLongitude: Number(absLon.toFixed(6)),
        nakshatra: nak.nakshatra,
        pada: nak.pada,
        nakshatraLord: nak.lord,
      };
    }
  }

  // Houses L1..L12
  const houses: HouseEntry[] = [];
  for (const line of sections['HOUSE LORDS'] || []) {
    const hm = line.match(/^L(\d+)\s*\(([^)]+)\):\s*Lord\s*([A-Za-z]+)\s*->\s*(.+)$/);
    if (!hm) continue;
    const houseNumber = Number(hm[1]);
    const houseLabel = `L${houseNumber}`;
    const signInfo = findSign(hm[2]);
    const sav = savByHouse[houseLabel] ?? 26;
    const savRating: HouseEntry['savRating'] = sav >= 28 ? 'Strong' : sav >= 25 ? 'Neutral' : 'Friction';
    const occupants = bodies.filter((b) => b.houseL === houseNumber && b.body !== 'Lagna').map((b) => b.body);
    const aspectedBy = bodies.filter((b) => b.aspectsL.includes(houseLabel)).map((b) => b.body);

    houses.push({
      houseNumber,
      houseLabel,
      sign: signInfo.english,
      signNumber: signInfo.number,
      lord: hm[3].trim(),
      lordSitsText: hm[4].trim(),
      sav,
      savRating,
      occupants,
      aspectedBy,
      bhavaChalitCusp: cuspMap[houseNumber] || null,
    });
  }

  // 6 Natal Promise Baseline Aspects -> 7 Canonical Lifeline Domains
  const baselineLines = sections['NATAL PROMISE BASELINE (6 LIFE ASPECTS — ZERO TRANSITS)'] || [];
  const rawAspects: Record<string, DomainBaselinePromise> = {};
  for (const line of baselineLines) {
    const clean = line.replace(/^-\s*/, '').trim();
    const parts = clean.split('|').map((s) => s.trim());
    const headM = parts[0]?.match(/^([^:]+):\s*(\d+)%\s*\[([^\]]+)\]/);
    if (!headM) continue;
    const name = headM[1].trim();
    const score = Number(headM[2]);
    const tier = headM[3].trim();
    const summary = parts[1] || '';
    const housesPart = parts.find((p) => p.startsWith('Houses:'))?.replace('Houses:', '') || '';
    const vargasPart = parts.find((p) => p.startsWith('Vargas:'))?.replace('Vargas:', '') || '';
    const karakasPart = parts.find((p) => p.startsWith('Karakas:'))?.replace('Karakas:', '') || '';
    const detailPart = parts.find((p) => p.startsWith('Detail:'))?.replace('Detail:', '').trim() || '';

    rawAspects[name] = {
      domainId: 'career',
      domainName: name,
      sourceAspectName: name,
      promiseScore: score,
      tier,
      summary,
      houses: housesPart.split(',').map((s) => s.trim()).filter(Boolean),
      vargas: vargasPart.split('/').map((s) => s.trim()).filter(Boolean),
      karakas: karakasPart.split(',').map((s) => s.trim()).filter(Boolean),
      detail: detailPart,
    };
  }

  const pickAspect = (keyPart: string) =>
    Object.values(rawAspects).find((a) => a.sourceAspectName.toLowerCase().includes(keyPart.toLowerCase()));

  const careerBase = pickAspect('Career');
  const financeBase = pickAspect('Finance');
  const marriageBase = pickAspect('Marriage');
  const familyBase = pickAspect('Family');
  const healthBase = pickAspect('Health');
  const legalBase = pickAspect('Litigation');

  // Synthesize the 7th Domain (Education, Skill Growth, Mentorship & Travel) deterministically from L5, L4, L9, L12 + Mercury/Jupiter/Ketu
  const l5Sav = savByHouse['L5'] ?? 25;
  const l4Sav = savByHouse['L4'] ?? 25;
  const l9Sav = savByHouse['L9'] ?? 25;
  const l12Sav = savByHouse['L12'] ?? 25;
  const eduScore = Math.min(96, Math.max(45, Math.round(((l5Sav + l4Sav + l9Sav + l12Sav) / 120) * 85 + 10)));

  const buildDomainEntry = (
    domainId: DomainId,
    domainName: string,
    base: DomainBaselinePromise | undefined,
    fallback: Omit<DomainBaselinePromise, 'domainId' | 'domainName'>
  ): DomainBaselinePromise => ({
    domainId,
    domainName,
    sourceAspectName: base?.sourceAspectName || fallback.sourceAspectName,
    promiseScore: base?.promiseScore ?? fallback.promiseScore,
    tier: base?.tier || fallback.tier,
    summary: base?.summary || fallback.summary,
    houses: base?.houses.length ? base.houses : fallback.houses,
    vargas: base?.vargas.length ? base.vargas : fallback.vargas,
    karakas: base?.karakas.length ? base.karakas : fallback.karakas,
    detail: base?.detail || fallback.detail,
  });

  const domainBaseline7: DomainBaselinePromise[] = [
    buildDomainEntry('career', 'Career & Authority', careerBase, {
      sourceAspectName: 'Career & Authority',
      promiseScore: 75,
      tier: 'High Promise',
      summary: 'Career baseline across D1/D9/D10',
      houses: ['L10', 'L6', 'L11', 'L1'],
      vargas: ['D1', 'D9', 'D10'],
      karakas: ['Sun', 'Saturn', 'Mercury'],
      detail: 'Synthesized from L10/L6/L11 house strength.',
    }),
    buildDomainEntry('finance', 'Finance, Wealth & Assets', financeBase, {
      sourceAspectName: 'Finance & Wealth',
      promiseScore: 75,
      tier: 'High Promise',
      summary: 'Finance baseline across D1/D2/D11',
      houses: ['L2', 'L11', 'L5', 'L9'],
      vargas: ['D1', 'D2', 'D11'],
      karakas: ['Jupiter', 'Venus', 'Mercury'],
      detail: 'Synthesized from L2/L11/L5/L9 wealth houses.',
    }),
    buildDomainEntry('relationships', 'Marriage, Relationships & Private Affairs', marriageBase, {
      sourceAspectName: 'Love & Marriage',
      promiseScore: 75,
      tier: 'High Promise',
      summary: 'Relationship & marriage baseline across D1/D9/D7',
      houses: ['L7', 'L5', 'L11', 'L12'],
      vargas: ['D1', 'D9', 'D7'],
      karakas: ['Venus', 'Jupiter', 'Moon'],
      detail: 'Synthesized from L7/L5/L11/L12 relationship axis.',
    }),
    buildDomainEntry('family', 'Family, Home, Children & Lineage', familyBase, {
      sourceAspectName: 'Family, Home & Lineage',
      promiseScore: 75,
      tier: 'High Promise',
      summary: 'Family & lineage baseline across D1/D4/D12',
      houses: ['L4', 'L2', 'L9', 'L5'],
      vargas: ['D1', 'D4', 'D12'],
      karakas: ['Moon', 'Jupiter', 'Sun'],
      detail: 'Synthesized from L4/L2/L9/L5.',
    }),
    buildDomainEntry('property_legal', 'Property, Real Estate, Vehicles & Legal', legalBase, {
      sourceAspectName: 'Litigation & Protection',
      promiseScore: 75,
      tier: 'High Promise',
      summary: 'Property & protection baseline across D1/D4/D6/D8/D30',
      houses: ['L4', 'L6', 'L8', 'L12', 'L9'],
      vargas: ['D1', 'D4', 'D6', 'D8', 'D30'],
      karakas: ['Mars', 'Saturn', 'Jupiter'],
      detail: 'Combines D4 fixed assets with L6/L8/L12/L9 litigation & protection.',
    }),
    {
      domainId: 'education_growth',
      domainName: 'Education, Skill Growth, Mentorship & Travel',
      sourceAspectName: 'Derived from L5/L4/L9/L12 + D24/D20',
      promiseScore: eduScore,
      tier: eduScore >= 75 ? 'High Promise' : eduScore >= 60 ? 'Moderate Promise' : 'Developing',
      summary: `Computed (${eduScore}%) across D1/D9/D20/D24`,
      houses: ['L5', 'L4', 'L9', 'L3', 'L12'],
      vargas: ['D1', 'D9', 'D20', 'D24'],
      karakas: ['Mercury', 'Jupiter', 'Ketu'],
      detail: `L5(SAV ${l5Sav}), L4(SAV ${l4Sav}), L9(SAV ${l9Sav}), L12(SAV ${l12Sav})`,
    },
    buildDomainEntry('health', 'Health, Vitality & Vulnerability', healthBase, {
      sourceAspectName: 'Health & Vitality',
      promiseScore: 75,
      tier: 'High Promise',
      summary: 'Health baseline across D1/D6/D27/D30',
      houses: ['L1', 'L6', 'L8', 'L12'],
      vargas: ['D1', 'D6', 'D27', 'D30'],
      karakas: ['Sun', 'Moon', 'Saturn'],
      detail: 'Synthesized from L1/L6/L8/L12 vitality houses.',
    }),
  ];

  const houseStrengthAndStars: HouseStrengthAndStarsArtifact = {
    profileCode,
    houses,
    domainBaseline7,
  };

  // Vimshottari Dasha Tree
  const dashaKey = Object.keys(sections).find((k) => k.startsWith('COMPLETE VIMSHOTTARI DASHA TIMELINE')) || '';
  const dashaLines = sections[dashaKey] || [];
  const mahadashas: MdNode[] = [];
  let currentMd: MdNode | null = null;
  let currentAd: MdNode['ads'][number] | null = null;

  for (const line of dashaLines) {
    const mdM = line.match(/^MD #(\d+):\s*([A-Za-z]+)\s*\|\s*([^.]+)\.\.([^\s(]+)\s*\((\d+)d\)/);
    if (mdM) {
      currentMd = {
        index: Number(mdM[1]),
        mdLord: mdM[2],
        startDate: mdM[3].trim(),
        endDate: mdM[4].trim(),
        days: Number(mdM[5]),
        ads: [],
      };
      mahadashas.push(currentMd);
      currentAd = null;
      continue;
    }

    const adM = line.match(/^AD #([^:]+):\s*([A-Za-z]+)-([A-Za-z]+)\s*\|\s*([^.]+)\.\.([^\s(]+)\s*\((\d+)d\)/);
    if (adM && currentMd) {
      currentAd = {
        code: adM[1].trim(),
        mdLord: adM[2],
        adLord: adM[3],
        startDate: adM[4].trim(),
        endDate: adM[5].trim(),
        days: Number(adM[6]),
        pds: [],
      };
      currentMd.ads.push(currentAd);
      continue;
    }

    const pdM = line.match(/^PD #(\d+):\s*([A-Za-z]+)\s*>\s*([A-Za-z]+)\s*>\s*([A-Za-z]+)\s*\|\s*([^.]+)\.\.([^\s(]+)\s*\((\d+)d\)/);
    if (pdM && currentAd) {
      currentAd.pds.push({
        index: Number(pdM[1]),
        mdLord: pdM[2],
        adLord: pdM[3],
        pdLord: pdM[4],
        startDate: pdM[5].trim(),
        endDate: pdM[6].trim(),
        days: Number(pdM[7]),
      });
    }
  }

  const totalPds = mahadashas.reduce((acc, md) => acc + md.ads.reduce((a, ad) => a + ad.pds.length, 0), 0);
  const dashaMasterTree: DashaMasterTreeArtifact = {
    profileCode,
    spanLabel: dashaKey,
    totalMds: mahadashas.length,
    totalPds,
    mahadashas,
  };

  // Vargas D1..D144
  const parsedVargas = new Map<number, VargaChartEntry>();

  // D1 directly from bodies
  parsedVargas.set(1, {
    code: 'D1',
    division: 1,
    name: 'RASHI',
    source: 'REST_NATAL_V1',
    lagna: {
      sign: natalCore.birthLagna.sign,
      signSanskrit: natalCore.birthLagna.signSanskrit,
      signNumber: natalCore.birthLagna.signNumber,
      degree: natalCore.birthLagna.degree,
      absLongitude: natalCore.birthLagna.absLongitude,
      nakshatra: natalCore.birthLagna.nakshatra,
      pada: natalCore.birthLagna.pada,
    },
    bodies: bodies
      .filter((b) => b.body !== 'Lagna')
      .map((b) => ({
        body: b.body,
        sign: b.sign,
        signSanskrit: b.signSanskrit,
        signNumber: b.signNumber,
        houseFromVargaLagna: b.houseL || ((b.signNumber - natalCore.birthLagna.signNumber + 12) % 12) + 1,
        degree: b.degree,
        absLongitude: b.absLongitude,
        nakshatra: b.nakshatra,
        pada: b.pada,
        retrograde: b.retrograde,
      })),
  });

  // D9 from [D9 NAVAMSA CHART]
  const d9Lines = sections['D9 NAVAMSA CHART'] || [];
  if (d9Lines.length) {
    const d9LagnaLine = d9Lines.find((l) => l.startsWith('D9 Lagna:')) || '';
    const d9LagnaSign = findSign(d9LagnaLine);
    const d9DegM = d9LagnaLine.match(/(\d+\s*°\s*\d+\s*'\s*\d+")/);
    const d9Deg = d9DegM ? d9DegM[1].trim() : `00° 00' 00"`;
    const d9AbsLon = (d9LagnaSign.number - 1) * 30 + parseDmsToDecimal(d9Deg);
    const d9Nak = nakshatraFromLongitude(d9AbsLon);
    const d9Bodies: VargaBodyPlacement[] = [];

    for (const line of d9Lines) {
      if (line.startsWith('D9 Lagna:')) continue;
      const parts = line.split('|').map((s) => s.trim());
      if (parts.length < 4) continue;
      const body = parts[0];
      const signInfo = findSign(parts[1]);
      const hMatch = parts[2].match(/H(\d+)/);
      const deg = parts[3].replace('Deg:', '').trim();
      const absLon = (signInfo.number - 1) * 30 + parseDmsToDecimal(deg);
      const nak = nakshatraFromLongitude(absLon);
      const retro = parts.some((p) => p.split(',').map((x) => x.trim()).includes('R'));
      d9Bodies.push({
        body,
        sign: signInfo.english,
        signSanskrit: signInfo.sanskrit,
        signNumber: signInfo.number,
        houseFromVargaLagna: hMatch ? Number(hMatch[1]) : ((signInfo.number - d9LagnaSign.number + 12) % 12) + 1,
        degree: deg,
        absLongitude: Number(absLon.toFixed(6)),
        nakshatra: nak.nakshatra,
        pada: nak.pada,
        retrograde: retro,
      });
    }

    parsedVargas.set(9, {
      code: 'D9',
      division: 9,
      name: 'NAVAMSA',
      source: 'REST_NATAL_V1',
      lagna: {
        sign: d9LagnaSign.english,
        signSanskrit: d9LagnaSign.sanskrit,
        signNumber: d9LagnaSign.number,
        degree: d9Deg,
        absLongitude: Number(d9AbsLon.toFixed(6)),
        nakshatra: d9Nak.nakshatra,
        pada: d9Nak.pada,
      },
      bodies: d9Bodies,
    });
  }

  // Parse all [VARGA D# - NAME] lines
  const allVargaKey = Object.keys(sections).find((k) => k.startsWith('ALL DIVISIONAL VARGAS')) || '';
  for (const line of sections[allVargaKey] || []) {
    const vm = line.match(/^\[VARGA D(\d+)\s*-\s*([^\]]+)\]\s*(.+)$/);
    if (!vm) continue;
    const division = Number(vm[1]);
    const name = vm[2].trim();
    const segments = vm[3].split('|').map((s) => s.trim());
    const lagnaSeg = segments[0] || '';
    const lagnaSign = findSign(lagnaSeg);
    const lagnaDegM = lagnaSeg.match(/(\d+\s*°\s*\d+\s*'\s*\d+")/);
    const lagnaDeg = lagnaDegM ? lagnaDegM[1].trim() : `00° 00' 00"`;
    const lagnaAbsLon = (lagnaSign.number - 1) * 30 + parseDmsToDecimal(lagnaDeg);
    const lagnaNak = nakshatraFromLongitude(lagnaAbsLon);
    const vBodies: VargaBodyPlacement[] = [];

    for (const seg of segments.slice(1)) {
      const hm = seg.match(/^H(\d+)\s+([^:]+):\s*(.+)$/);
      if (!hm) continue;
      const house = Number(hm[1]);
      const signInfo = findSign(hm[2]);
      for (const item of hm[3].split(',')) {
        const bm = item.trim().match(/^([A-Za-z]+)(\(R\))?\s+(\d+\s*°\s*\d+\s*'\s*\d+")/);
        if (!bm) continue;
        const body = bm[1].trim();
        const retro = Boolean(bm[2]);
        const deg = bm[3].trim();
        const absLon = (signInfo.number - 1) * 30 + parseDmsToDecimal(deg);
        const nak = nakshatraFromLongitude(absLon);
        vBodies.push({
          body,
          sign: signInfo.english,
          signSanskrit: signInfo.sanskrit,
          signNumber: signInfo.number,
          houseFromVargaLagna: house,
          degree: deg,
          absLongitude: Number(absLon.toFixed(6)),
          nakshatra: nak.nakshatra,
          pada: nak.pada,
          retrograde: retro,
        });
      }
    }

    parsedVargas.set(division, {
      code: `D${division}`,
      division,
      name,
      source: 'REST_NATAL_V1',
      lagna: {
        sign: lagnaSign.english,
        signSanskrit: lagnaSign.sanskrit,
        signNumber: lagnaSign.number,
        degree: lagnaDeg,
        absLongitude: Number(lagnaAbsLon.toFixed(6)),
        nakshatra: lagnaNak.nakshatra,
        pada: lagnaNak.pada,
      },
      bodies: vBodies,
    });
  }

  // Deterministic computation of ALL missing D1..D49 + higher classical divisions up to D144
  const d1BodyCoords = bodies
    .filter((b) => b.body !== 'Lagna')
    .map((b) => ({
      body: b.body,
      absLongitude: b.absLongitude,
      retrograde: b.retrograde,
    }));

  const targetDivisions: number[] = [];
  for (let d = 1; d <= 49; d++) targetDivisions.push(d);
  for (const d of [50, 54, 60, 64, 72, 81, 84, 96, 100, 108, 120, 132, 144]) {
    if (!targetDivisions.includes(d)) targetDivisions.push(d);
  }

  const allCharts: VargaChartEntry[] = targetDivisions.map((div) => {
    const existing = parsedVargas.get(div);
    if (existing) return existing;
    return computeZodiacalVargaChart(
      div,
      VARGA_NAMES[div] || `DIVISION_${div}`,
      natalCore.birthLagna.absLongitude,
      d1BodyCoords
    );
  });

  const restParsedCount = allCharts.filter((c) => c.source === 'REST_NATAL_V1').length;
  const computedCount = allCharts.filter((c) => c.source === 'COMPUTED_D1_ZODIACAL').length;

  const vargasCatalog: VargasCatalogArtifact = {
    profileCode,
    totalCharts: allCharts.length,
    restParsedCount,
    computedCount,
    charts: allCharts,
  };

  return {
    natalCore,
    houseStrengthAndStars,
    ashtakavargaAndBalas,
    dashaMasterTree,
    vargasCatalog,
  };
}

export function extractApproximateAgeHint(ageBracket: AgeBracket): string {
  return `${ageBracket.from} to ${ageBracket.to} years`;
}
