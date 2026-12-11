import type {
  DrugResult,
  PatentDetail,
  PatentStatus,
  PatentSummary,
  PatentType,
  QueryType,
  VerifyLink,
} from '../types/patent';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Auto-detect whether user input is a patent number (US, EP, WO/PCT, IN)
 * or a drug name (generic / brand).
 */
export function detectQueryType(rawInput: string): QueryType {
  const input = rawInput.trim();
  if (!input) return 'drug';

  const normalized = input.toUpperCase().replace(/\s+/g, ' ');

  // WO / PCT formats: WO 2003/004498, WO2003004498A1, PCT/US2002/021349
  if (/^(WO[\s/-]?\d{2,4}[\s/-]?\d{4,7}[A-Z0-9]*|PCT\/[A-Z]{2}\d{2,4}\/\d{4,7})$/i.test(normalized)) {
    return 'patent-wo';
  }

  // EP formats: EP 1412357, EP1412357B1, EP 1,412,357 A1
  if (/^EP[\s-]?[\d,]{6,9}[\s-]?([AB]\d?)?$/i.test(normalized)) {
    return 'patent-ep';
  }

  // Indian formats: IN 209816, IN209816, IN 201617012345, IN-209816, 201617012345 (12-digit IN app), 1234/DELNP/2010
  if (
    /^IN[\s-]?[\d,]{5,12}([\s/][A-Z0-9]+)*$/i.test(normalized) ||
    /^\d{1,6}\/(DEL|MUM|CHE|KOL)(NP)?\/\d{4}$/i.test(normalized) ||
    /^20\d{10}$/.test(normalized.replace(/[\s,-]/g, ''))
  ) {
    return 'patent-in';
  }

  // US formats: US 7,326,708, US7326708B2, US 2005/0123456 A1, RE44,186, or bare comma-formatted 7-8 digit US patent like 7,326,708
  if (
    /^US[\s-]?(RE|PP|D|H)?[\d,/]{5,14}[\s-]?([ABCEHP]\d?)?$/i.test(normalized) ||
    /^RE[\s-]?[\d,]{4,6}$/i.test(normalized) ||
    /^\d{1,2},\d{3},\d{3}$/.test(normalized)
  ) {
    return 'patent-us';
  }

  // Bare 6-8 digit numeric string: default to US if >=7 digits, IN if 6 digits
  const digitsOnly = normalized.replace(/[\s,]/g, '');
  if (/^\d{7,8}$/.test(digitsOnly)) {
    return 'patent-us';
  }
  if (/^\d{6}$/.test(digitsOnly)) {
    return 'patent-in';
  }

  return 'drug';
}

export function getQueryTypeLabel(type: QueryType): string {
  switch (type) {
    case 'patent-us':
      return 'US Patent Number';
    case 'patent-ep':
      return 'European (EP) Patent Number';
    case 'patent-wo':
      return 'WIPO / PCT Publication';
    case 'patent-in':
      return 'Indian (IN) Patent Number';
    default:
      return 'Drug Name (Generic / Brand)';
  }
}

export function isValidIsoDate(dateStr: string | null | undefined): dateStr is string {
  if (!dateStr || !ISO_DATE_RE.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Deterministic calculation of nominal patent expiry: filingDate + 20 years.
 * Always calculated in the app, never by AI.
 */
export function calculateNominalExpiry(filingDate: string | null | undefined): string | null {
  if (!isValidIsoDate(filingDate)) return null;
  const [year, month, day] = filingDate.split('-').map(Number);
  const targetYear = year + 20;
  // Handle Feb 29 filing date on non-leap target year
  const isTargetLeap =
    (targetYear % 4 === 0 && targetYear % 100 !== 0) || targetYear % 400 === 0;
  const targetDay = month === 2 && day === 29 && !isTargetLeap ? 28 : day;
  const mm = String(month).padStart(2, '0');
  const dd = String(targetDay).padStart(2, '0');
  return `${targetYear}-${mm}-${dd}`;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isFutureDate(isoDate: string | null | undefined): boolean {
  if (!isValidIsoDate(isoDate)) return false;
  return isoDate > getTodayISO();
}

export function getLatestDate(dates: Array<string | null | undefined>): string | null {
  const valid = dates.filter(isValidIsoDate).sort();
  return valid.length > 0 ? valid[valid.length - 1] : null;
}

export function getDistinctCountries(patents: PatentSummary[]): string[] {
  const set = new Set<string>();
  for (const p of patents) {
    if (p.country) {
      set.add(p.country.toUpperCase());
    }
  }
  return Array.from(set);
}

export interface ParsedPatentId {
  countryCode: string;
  compactNumber: string; // e.g. "7326708" or "2003004498" or "209816"
  kindCode: string;      // e.g. "B2", "A1", ""
  googleId: string;      // e.g. "US7326708" or "WO2003004498A1"
  espacenetPn: string;   // e.g. "US7326708"
  woDocId: string | null;
}

/**
 * Normalize a patent number into components for deterministic official registry links.
 */
export function parsePatentIdentifier(
  rawNumber: string,
  countryHint?: string
): ParsedPatentId {
  const trimmed = rawNumber.trim().toUpperCase();
  const hint = (countryHint ?? '').trim().toUpperCase();

  // Detect leading 2-letter country prefix
  const prefixMatch = trimmed.match(/^([A-Z]{2})[\s/-]*(.+)$/);
  let countryCode = hint || 'US';
  let remainder = trimmed;

  if (prefixMatch && ['US', 'EP', 'WO', 'IN', 'JP', 'CN', 'CA', 'AU', 'KR', 'GB', 'DE', 'FR'].includes(prefixMatch[1])) {
    countryCode = prefixMatch[1];
    remainder = prefixMatch[2];
  }

  // Strip commas, spaces, hyphens, slashes for compact lookup
  const stripped = remainder.replace(/[\s,/-]+/g, '');

  // Extract trailing kind code if present (e.g., B2, A1, B1, C)
  let compactNumber = stripped;
  let kindCode = '';
  const kindMatch = stripped.match(/^([A-Z]*\d+)([A-Z]\d?)$/);
  if (kindMatch) {
    compactNumber = kindMatch[1];
    kindCode = kindMatch[2];
  }

  // Handle WO 2-digit vs 4-digit year normalization for PATENTSCOPE
  let woDocId: string | null = null;
  if (countryCode === 'WO') {
    let woBody = compactNumber;
    // e.g. WO 03/004498 -> WO2003004498
    if (/^\d{8}$/.test(woBody)) {
      const yy = Number(woBody.slice(0, 2));
      const yyyy = yy >= 78 ? `19${woBody.slice(0, 2)}` : `20${woBody.slice(0, 2)}`;
      woBody = `${yyyy}${woBody.slice(2)}`;
      compactNumber = woBody;
    }
    woDocId = `WO${compactNumber}`;
  }

  const googleId = `${countryCode}${compactNumber}${kindCode}`;
  const espacenetPn = `${countryCode}${compactNumber}`;

  return {
    countryCode,
    compactNumber,
    kindCode,
    googleId,
    espacenetPn,
    woDocId,
  };
}

/**
 * Build verification links strictly from the patent number in the app (never from AI).
 */
export function buildVerifyLinks(
  patentNumber: string,
  countryHint?: string
): VerifyLink[] {
  const parsed = parsePatentIdentifier(patentNumber, countryHint);
  const ccNum = `${parsed.countryCode}${parsed.compactNumber}`;
  const googlePath = parsed.googleId || ccNum;

  const links: VerifyLink[] = [
    {
      id: 'google-patents',
      name: 'Google Patents',
      jurisdiction: 'Global',
      description: 'Full specification, claims, legal events, patent family, and PDF download.',
      url: `https://patents.google.com/patent/${encodeURIComponent(googlePath)}`,
      primary: true,
    },
    {
      id: 'espacenet',
      name: 'Espacenet (EPO)',
      jurisdiction: 'Europe & Global',
      description: 'Official European Patent Office bibliographic data, INPADOC family, and legal status.',
      url: `https://worldwide.espacenet.com/patent/search?q=pn%3D${encodeURIComponent(parsed.espacenetPn)}`,
      primary: parsed.countryCode === 'EP',
    },
  ];

  if (parsed.countryCode === 'WO' && parsed.woDocId) {
    links.push({
      id: 'wipo-patentscope',
      name: 'WIPO PATENTSCOPE',
      jurisdiction: 'WIPO / PCT',
      description: 'Official PCT international publication, ISR/IPRP search reports, and national phase entries.',
      url: `https://patentscope.wipo.int/search/en/detail.jsf?docId=${encodeURIComponent(parsed.woDocId)}`,
      primary: true,
    });
  } else {
    links.push({
      id: 'wipo-patentscope-search',
      name: 'WIPO PATENTSCOPE Search',
      jurisdiction: 'WIPO / PCT',
      description: 'Search related PCT international applications and national phase records.',
      url: `https://patentscope.wipo.int/search/en/result.jsf?query=${encodeURIComponent(parsed.espacenetPn)}`,
      primary: false,
    });
  }

  if (parsed.countryCode === 'IN') {
    links.push({
      id: 'inpass',
      name: 'InPASS (Indian Patent Office)',
      jurisdiction: 'India',
      description: 'Official Indian Patent Advanced Search System — paste the patent/application number into the public search form.',
      url: 'https://iprsearch.ipindia.gov.in/PublicSearch/',
      primary: true,
      copyNumber: parsed.compactNumber,
    });
  } else {
    links.push({
      id: 'inpass-general',
      name: 'InPASS (Indian Patent Office)',
      jurisdiction: 'India',
      description: 'Search corresponding Indian national phase filings and granted Indian patents.',
      url: 'https://iprsearch.ipindia.gov.in/PublicSearch/',
      primary: false,
    });
  }

  if (parsed.countryCode === 'US') {
    links.push({
      id: 'uspto-public-search',
      name: 'USPTO Patent Public Search',
      jurisdiction: 'United States',
      description: 'Verify US grant record, maintenance fee status, and Orange Book patent term extensions.',
      url: `https://ppubs.uspto.gov/pubwebapp/static/pages/ppubsbasic.html`,
      primary: false,
      copyNumber: parsed.compactNumber,
    });
  }

  return links;
}

export function formatPatentType(type: PatentType | string): string {
  switch (type) {
    case 'compound':
      return 'Compound';
    case 'salt-or-polymorph':
      return 'Salt / Polymorph';
    case 'composition':
      return 'Composition';
    case 'process':
      return 'Process';
    case 'method-of-use':
      return 'Method of Use';
    default:
      return 'Other';
  }
}

export function formatPatentStatus(status: PatentStatus | string): string {
  switch (status) {
    case 'in-force':
      return 'In Force';
    case 'expired':
      return 'Expired';
    case 'pending':
      return 'Pending';
    case 'revoked':
      return 'Revoked';
    default:
      return 'Unknown';
  }
}

export function formatCountryName(code: string): string {
  switch (code.toUpperCase()) {
    case 'US':
      return 'United States (US)';
    case 'EP':
      return 'Europe (EP)';
    case 'WO':
      return 'WIPO / PCT (WO)';
    case 'IN':
      return 'India (IN)';
    case 'JP':
      return 'Japan (JP)';
    case 'CN':
      return 'China (CN)';
    case 'CA':
      return 'Canada (CA)';
    default:
      return code.toUpperCase();
  }
}

export function formatRelativeCacheAge(cachedAt: number): string {
  const diffMs = Date.now() - cachedAt;
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export interface TimelineItem {
  id: string;
  date: string;
  label: string;
  detail: string;
  category: 'priority' | 'filing' | 'publication' | 'grant' | 'approval' | 'exclusivity' | 'expiry' | 'nominal-expiry';
  isFuture: boolean;
  patentNumber?: string;
}

export function buildDrugTimeline(drug: DrugResult): TimelineItem[] {
  const items: TimelineItem[] = [];

  if (isValidIsoDate(drug.fdaApprovalDate)) {
    items.push({
      id: `fda-approval-${drug.fdaApprovalDate}`,
      date: drug.fdaApprovalDate,
      label: 'US FDA Approval',
      detail: `${drug.genericName}${drug.brandNames.length ? ` (${drug.brandNames.join(', ')})` : ''}${drug.ndaNumbers.length ? ` · ${drug.ndaNumbers.join(', ')}` : ''}`,
      category: 'approval',
      isFuture: isFutureDate(drug.fdaApprovalDate),
    });
  }

  for (const p of drug.patents) {
    if (isValidIsoDate(p.priorityDate)) {
      items.push({
        id: `prio-${p.number}-${p.priorityDate}`,
        date: p.priorityDate,
        label: `Priority · ${p.number}`,
        detail: `${p.country} ${formatPatentType(p.type)} patent earliest priority${p.title ? ` — ${p.title}` : ''}`,
        category: 'priority',
        isFuture: isFutureDate(p.priorityDate),
        patentNumber: p.number,
      });
    }
    if (isValidIsoDate(p.filingDate)) {
      items.push({
        id: `file-${p.number}-${p.filingDate}`,
        date: p.filingDate,
        label: `Filing · ${p.number}`,
        detail: `${p.country} ${formatPatentType(p.type)} application filed`,
        category: 'filing',
        isFuture: isFutureDate(p.filingDate),
        patentNumber: p.number,
      });
    }
    if (isValidIsoDate(p.grantDate)) {
      items.push({
        id: `grant-${p.number}-${p.grantDate}`,
        date: p.grantDate,
        label: `Grant · ${p.number}`,
        detail: `${p.country} ${formatPatentType(p.type)} patent granted`,
        category: 'grant',
        isFuture: isFutureDate(p.grantDate),
        patentNumber: p.number,
      });
    }
    if (isValidIsoDate(p.expiryDate)) {
      items.push({
        id: `exp-${p.number}-${p.expiryDate}`,
        date: p.expiryDate,
        label: `Expiry · ${p.number}`,
        detail: `${p.country} ${formatPatentType(p.type)} patent expires (${formatPatentStatus(p.status)})`,
        category: 'expiry',
        isFuture: isFutureDate(p.expiryDate),
        patentNumber: p.number,
      });
    }
  }

  for (const ex of drug.exclusivities) {
    if (isValidIsoDate(ex.expiry)) {
      items.push({
        id: `excl-${ex.code}-${ex.expiry}`,
        date: ex.expiry,
        label: `FDA Exclusivity Expiry · ${ex.code}`,
        detail: ex.meaning,
        category: 'exclusivity',
        isFuture: isFutureDate(ex.expiry),
      });
    }
  }

  return items.sort((a, b) => a.date.localeCompare(b.date));
}

export function buildPatentTimeline(patent: PatentDetail): TimelineItem[] {
  const items: TimelineItem[] = [];

  if (isValidIsoDate(patent.priorityDate)) {
    items.push({
      id: 'pat-priority',
      date: patent.priorityDate,
      label: 'Earliest Priority Date',
      detail: patent.priorityNumbers.length
        ? `Priority filing(s): ${patent.priorityNumbers.join(', ')}`
        : 'Earliest claimed priority date',
      category: 'priority',
      isFuture: isFutureDate(patent.priorityDate),
    });
  }

  if (isValidIsoDate(patent.filingDate)) {
    items.push({
      id: 'pat-filing',
      date: patent.filingDate,
      label: 'Application Filing Date',
      detail: patent.applicationNumber
        ? `Application ${patent.applicationNumber}`
        : `Filed in ${formatCountryName(patent.country)}`,
      category: 'filing',
      isFuture: isFutureDate(patent.filingDate),
    });
  }

  if (isValidIsoDate(patent.publicationDate)) {
    items.push({
      id: 'pat-publication',
      date: patent.publicationDate,
      label: 'Publication Date',
      detail: `Published as ${patent.number}`,
      category: 'publication',
      isFuture: isFutureDate(patent.publicationDate),
    });
  }

  if (isValidIsoDate(patent.grantDate)) {
    items.push({
      id: 'pat-grant',
      date: patent.grantDate,
      label: 'Patent Grant Date',
      detail: `Granted in ${formatCountryName(patent.country)}`,
      category: 'grant',
      isFuture: isFutureDate(patent.grantDate),
    });
  }

  const nominalExpiry = calculateNominalExpiry(patent.filingDate);
  if (nominalExpiry && nominalExpiry !== patent.expiryDate) {
    items.push({
      id: 'pat-nominal-expiry',
      date: nominalExpiry,
      label: 'Nominal 20-Year Expiry (App-Calculated)',
      detail: 'Calculated deterministically as Filing Date + 20 years (excluding term extensions/adjustments).',
      category: 'nominal-expiry',
      isFuture: isFutureDate(nominalExpiry),
    });
  }

  if (isValidIsoDate(patent.expiryDate)) {
    items.push({
      id: 'pat-expiry',
      date: patent.expiryDate,
      label:
        nominalExpiry && patent.expiryDate > nominalExpiry
          ? 'Extended Patent Expiry'
          : 'Patent Expiry Date',
      detail: patent.extensions
        ? patent.extensions
        : `Status: ${formatPatentStatus(patent.status)}`,
      category: 'expiry',
      isFuture: isFutureDate(patent.expiryDate),
    });
  }

  return items.sort((a, b) => a.date.localeCompare(b.date));
}
