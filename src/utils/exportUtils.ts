import type { DrugResult, PatentDetail } from '../types/patent';
import { calculateNominalExpiry } from './patentUtils';

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'export';
}

export function exportDrugAsJSON(drug: DrugResult): void {
  const filename = `drug-patents-${slugify(drug.genericName)}.json`;
  triggerDownload(JSON.stringify(drug, null, 2), filename, 'application/json;charset=utf-8');
}

export function exportDrugAsCSV(drug: DrugResult): void {
  const lines: string[] = [];

  lines.push(
    [
      'Record Type',
      'Generic Name',
      'Brand Names',
      'Company',
      'CAS Number',
      'Synopsis',
      'NDA Numbers',
      'Patent / Exclusivity / Route ID',
      'Country / Jurisdiction',
      'Category / Meaning',
      'Title / Summary',
      'Priority Date',
      'Filing Date',
      'Grant Date',
      'Nominal Expiry (+20y)',
      'Expiry Date',
      'Status',
      'Confidence',
      'Estimated Accuracy (%)',
      'Data As Of',
    ]
      .map(escapeCsvCell)
      .join(',')
  );

  for (const p of drug.patents) {
    lines.push(
      [
        'Patent',
        drug.genericName,
        drug.brandNames.join('; '),
        drug.company ?? '',
        drug.casNumber ?? '',
        drug.synopsis ?? '',
        drug.ndaNumbers.join('; '),
        p.number,
        p.country,
        p.type,
        p.title ?? '',
        p.priorityDate ?? '',
        p.filingDate ?? '',
        p.grantDate ?? '',
        calculateNominalExpiry(p.filingDate) ?? '',
        p.expiryDate ?? '',
        p.status,
        p.confidence,
        typeof p.accuracyScore === 'number' ? p.accuracyScore : '',
        drug.dataAsOf,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  for (const route of drug.processOverview?.routes ?? []) {
    lines.push(
      [
        'Process Route',
        drug.genericName,
        drug.brandNames.join('; '),
        drug.company ?? '',
        drug.casNumber ?? '',
        drug.synopsis ?? '',
        drug.ndaNumbers.join('; '),
        route.patentNumbers.join('; '),
        '',
        route.kind,
        `${route.title}: ${route.summary}`,
        '',
        '',
        '',
        '',
        '',
        '',
        route.confidence,
        route.accuracyScore,
        drug.dataAsOf,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  for (const ex of drug.exclusivities) {
    lines.push(
      [
        'FDA Exclusivity',
        drug.genericName,
        drug.brandNames.join('; '),
        drug.company ?? '',
        drug.casNumber ?? '',
        drug.synopsis ?? '',
        drug.ndaNumbers.join('; '),
        ex.code,
        'US',
        ex.meaning,
        '',
        '',
        '',
        '',
        '',
        ex.expiry ?? '',
        '',
        '',
        typeof drug.accuracyScore === 'number' ? drug.accuracyScore : '',
        drug.dataAsOf,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  const filename = `drug-patents-${slugify(drug.genericName)}.csv`;
  triggerDownload(lines.join('\n'), filename, 'text/csv;charset=utf-8');
}

export function exportPatentAsJSON(patent: PatentDetail): void {
  const payload = {
    ...patent,
    calculatedNominalExpiry: calculateNominalExpiry(patent.filingDate),
  };
  const filename = `patent-${slugify(patent.number)}.json`;
  triggerDownload(JSON.stringify(payload, null, 2), filename, 'application/json;charset=utf-8');
}

export function exportPatentAsCSV(patent: PatentDetail): void {
  const lines: string[] = [];
  const nominalExpiry = calculateNominalExpiry(patent.filingDate);

  lines.push(['Section', 'Key / Number', 'Category / Country', 'Value / Summary', 'Metadata'].map(escapeCsvCell).join(','));

  const overviewRows: Array<[string, string, string]> = [
    ['Patent Number', patent.country, patent.number],
    ['Title', patent.type, patent.title ?? ''],
    ['Status', patent.confidence, patent.status],
    [
      'Estimated Accuracy (%)',
      patent.confidence,
      typeof patent.accuracyScore === 'number' ? `${patent.accuracyScore}%` : '',
    ],
    ['Accuracy Rationale', '', patent.accuracyRationale ?? ''],
    ['Application Number', patent.country, patent.applicationNumber ?? ''],
    ['Family ID', '', patent.familyId ?? ''],
    ['CAS Registry Number', '', patent.casNumber ?? ''],
    ['Priority Numbers', '', patent.priorityNumbers.join('; ')],
    ['CPC Codes', '', patent.cpc.join('; ')],
    ['Assignees', '', patent.assignees.join('; ')],
    ['Inventors', '', patent.inventors.join('; ')],
    ['Priority Date', '', patent.priorityDate ?? ''],
    ['Filing Date', '', patent.filingDate ?? ''],
    ['Publication Date', '', patent.publicationDate ?? ''],
    ['Grant Date', '', patent.grantDate ?? ''],
    ['Nominal Expiry (+20y)', 'App-Calculated', nominalExpiry ?? ''],
    ['Expiry Date', '', patent.expiryDate ?? ''],
    ['Extensions', '', patent.extensions ?? ''],
    ['Data As Of', '', patent.dataAsOf],
  ];

  for (const [k, cat, val] of overviewRows) {
    lines.push(['Metadata', k, cat, val, ''].map(escapeCsvCell).join(','));
  }

  for (const claim of patent.claims) {
    lines.push(
      [
        'Claim',
        `Claim ${claim.number}`,
        claim.category,
        claim.text,
        claim.dependsOn ? `Depends on Claim ${claim.dependsOn}` : 'Independent',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  for (const ex of patent.examples) {
    const meta = [
      ex.temperatures.length ? `Temp: ${ex.temperatures.join('; ')}` : '',
      ex.durations.length ? `Time: ${ex.durations.join('; ')}` : '',
      ex.yields.length ? `Yield: ${ex.yields.join('; ')}` : '',
      `Confidence: ${ex.confidence}`,
      typeof ex.accuracyScore === 'number' ? `Est. Accuracy: ${ex.accuracyScore}%` : '',
      ex.verificationNote ? `Verify: ${ex.verificationNote}` : '',
    ]
      .filter(Boolean)
      .join(' | ');
    lines.push(
      ['Example', ex.title, ex.kind, ex.steps.join(' -> '), meta]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  for (const member of patent.family) {
    lines.push(
      ['Family', member.number, member.country, member.publicationDate ?? '', '']
        .map(escapeCsvCell)
        .join(',')
    );
  }

  const filename = `patent-${slugify(patent.number)}.csv`;
  triggerDownload(lines.join('\n'), filename, 'text/csv;charset=utf-8');
}
