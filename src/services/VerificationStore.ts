export interface ChecklistDefinition {
  id: string;
  label: string;
  description: string;
}

export const DRUG_VERIFICATION_ITEMS: ChecklistDefinition[] = [
  {
    id: 'drug-identifiers',
    label: 'Generic, brand, CAS & NDA identifiers',
    description:
      'Confirm INN generic name, CAS Registry Number, and US FDA NDA/BLA numbers against FDA Orange Book or PubChem.',
  },
  {
    id: 'drug-us-patents',
    label: 'US Orange Book patents & exclusivities',
    description:
      'Check live FDA Orange Book listings for recently added patents, delistings, and active pediatric or NCE exclusivities.',
  },
  {
    id: 'drug-global-equivalents',
    label: 'EP, WO/PCT & Indian patent equivalents',
    description:
      'Verify national phase entries, EPO grant/opposition status, and InPASS records in India.',
  },
  {
    id: 'drug-expiry-extensions',
    label: 'Expiry dates & term extensions (PTE / SPC / PED)',
    description:
      'Confirm patent term adjustments, 35 U.S.C. 156 extensions, SPCs, and maintenance fee payment status.',
  },
  {
    id: 'drug-process-patents',
    label: 'Process-of-preparation patent disclosures',
    description:
      'Review original patent specifications for disclosed process claim scope, route updates, and formulation patents.',
  },
];

export const PATENT_VERIFICATION_ITEMS: ChecklistDefinition[] = [
  {
    id: 'pat-bibliographic',
    label: 'Bibliographic identifiers & CPC codes',
    description:
      'Verify publication number, application number, family ID, assignees, and CPC classifications on Google Patents or Espacenet.',
  },
  {
    id: 'pat-dates',
    label: 'Key dates, nominal 20-year expiry & extensions',
    description:
      'Confirm priority, filing, grant, terminal disclaimers, PTA/PTE extensions, and maintenance fee status.',
  },
  {
    id: 'pat-claims',
    label: 'Granted independent & dependent claims',
    description:
      'Compare summarised claim scope against the official granted claims text (claims often narrow during prosecution).',
  },
  {
    id: 'pat-procedure',
    label: 'Disclosed process claims & worked examples',
    description:
      'Cross-check process claim numbers and disclosed example parameters (temperatures, durations, yields) in the full patent PDF.',
  },
  {
    id: 'pat-legal-status',
    label: 'Current legal status & litigation history',
    description:
      'Confirm live legal status (in force, expired, lapsed, revoked, or under opposition/IPR) on the official patent office register.',
  },
];

const VERIFY_PREFIX = 'dpr:verify:v1:';

function buildKey(scope: 'drug' | 'patent', identifier: string): string {
  const norm = identifier.trim().toLowerCase().replace(/\s+/g, ' ');
  return `${VERIFY_PREFIX}${scope}:${norm}`;
}

export function loadVerificationState(
  scope: 'drug' | 'patent',
  identifier: string
): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(buildKey(scope, identifier));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, boolean>;
    }
    return {};
  } catch {
    return {};
  }
}

export function saveVerificationState(
  scope: 'drug' | 'patent',
  identifier: string,
  state: Record<string, boolean>
): void {
  try {
    localStorage.setItem(buildKey(scope, identifier), JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function toggleVerificationItem(
  scope: 'drug' | 'patent',
  identifier: string,
  itemId: string
): Record<string, boolean> {
  const current = loadVerificationState(scope, identifier);
  const next = { ...current, [itemId]: !current[itemId] };
  saveVerificationState(scope, identifier, next);
  return next;
}

export function resetVerificationState(
  scope: 'drug' | 'patent',
  identifier: string
): Record<string, boolean> {
  try {
    localStorage.removeItem(buildKey(scope, identifier));
  } catch {
    // Ignore storage errors
  }
  return {};
}
