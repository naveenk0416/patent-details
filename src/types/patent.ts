export type PatentType =
  | 'compound'
  | 'salt-or-polymorph'
  | 'composition'
  | 'process'
  | 'method-of-use'
  | 'other';

export type PatentStatus =
  | 'in-force'
  | 'expired'
  | 'pending'
  | 'revoked'
  | 'unknown';

export type ConfidenceLevel = 'high' | 'medium' | 'low';

export interface PatentSummary {
  number: string;
  country: 'US' | 'EP' | 'WO' | 'IN' | string;
  type: PatentType;
  title: string | null;
  filingDate: string | null;
  priorityDate: string | null;
  grantDate: string | null;
  expiryDate: string | null;
  status: PatentStatus;
  confidence: ConfidenceLevel;
  accuracyScore?: number | null;
}

export interface DrugExclusivity {
  code: string;
  meaning: string;
  expiry: string | null;
}

export interface DrugProcessRoute {
  title: string;
  kind: 'synthesis' | 'salt-or-polymorph' | 'formulation' | 'other';
  patentNumbers: string[];
  summary: string;
  keyStages: string[];
  accuracyScore: number;
  confidence: ConfidenceLevel;
  verificationNote: string;
}

export interface DrugProcessOverview {
  summary: string | null;
  overallAccuracyScore: number;
  accuracyRationale: string;
  routes: DrugProcessRoute[];
  limitations: string[];
}

export interface DrugResult {
  genericName: string;
  brandNames: string[];
  company: string | null;
  casNumber: string | null;
  synopsis: string | null;
  ndaNumbers: string[];
  fdaApprovalDate?: string | null;
  accuracyScore?: number;
  accuracyRationale?: string | null;
  processOverview?: DrugProcessOverview | null;
  patents: PatentSummary[];
  exclusivities: DrugExclusivity[];
  notFound: string[];
  dataAsOf: string;
}

export interface SearchSuggestion {
  query: string;
  label: string;
  reason: string;
  kind: 'spelling' | 'related-drug' | 'related-patent';
}

export interface DrugSearchResponse {
  query: string;
  detectedType: QueryType;
  exactMatch: boolean;
  matches: DrugResult[];
  matchedPatentNumber?: string | null;
  didYouMean?: SearchSuggestion[];
}

export interface PatentClaim {
  number: number;
  text: string;
  category: string;
  dependsOn: number | null;
}

export interface PatentExample {
  title: string;
  kind: 'synthesis' | 'formulation';
  steps: string[];
  temperatures: string[];
  durations: string[];
  yields: string[];
  confidence: ConfidenceLevel;
  accuracyScore?: number;
  verificationNote?: string | null;
}

export interface PatentFamilyMember {
  number: string;
  country: string;
  publicationDate: string | null;
}

export interface PatentDetail extends PatentSummary {
  applicationNumber: string | null;
  publicationDate?: string | null;
  familyId: string | null;
  casNumber?: string | null;
  priorityNumbers: string[];
  cpc: string[];
  assignees: string[];
  inventors: string[];
  ndaNumbers?: string[];
  abstract: string | null;
  accuracyScore?: number;
  accuracyRationale?: string | null;
  claims: PatentClaim[];
  processClaims: number[];
  examples: PatentExample[];
  family: PatentFamilyMember[];
  extensions: string | null;
  notFound: string[];
  dataAsOf: string;
}

export type QueryType = 'drug' | 'patent-us' | 'patent-ep' | 'patent-wo' | 'patent-in';

export interface CacheRecord<T> {
  key: string;
  data: T;
  cachedAt: number;
  expiresAt: number;
}

export interface CachedSearchSummary {
  query: string;
  detectedType: QueryType;
  cachedAt: number;
  matchCount: number;
  primaryGenericName: string;
  totalPatents: number;
}

export interface VerifyLink {
  id: string;
  name: string;
  jurisdiction: string;
  description: string;
  url: string;
  primary: boolean;
  copyNumber?: string;
}
