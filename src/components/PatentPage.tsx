import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Copy,
  FlaskConical,
  Globe,
  Scale,
} from 'lucide-react';
import {
  PATENT_VERIFICATION_ITEMS,
  loadVerificationState,
  resetVerificationState,
  toggleVerificationItem,
} from '../services/VerificationStore';
import type { DrugResult, PatentDetail, PatentSummary } from '../types/patent';
import { exportPatentAsCSV, exportPatentAsJSON } from '../utils/exportUtils';
import {
  buildPatentTimeline,
  buildVerifyLinks,
  calculateNominalExpiry,
  formatCountryName,
  formatPatentType,
} from '../utils/patentUtils';
import {
  AccuracyRatingBar,
  ActionToolbar,
  AiDataBanner,
  ConfidenceIndicator,
  CopyableMono,
  NotFoundNotice,
  ResearchLoadingState,
  StatusLabel,
  VerificationChecklistPanel,
  VerticalTimeline,
} from './SharedUI';

type PatentTab = 'procedure' | 'claims' | 'family' | 'timeline' | 'verify';

const PATENT_RESEARCH_STAGES = [
  'Retrieving patent identifiers, application numbers, and CPC codes…',
  'Evaluating key dates and patent term extensions…',
  'Analysing process-of-preparation claims and worked examples…',
  'Summarizing independent and dependent patent claims…',
  'Mapping international patent family equivalents…',
];

const CLAIM_FILTERS = [
  { id: 'all', label: 'All Claims' },
  { id: 'compound', label: 'Compound' },
  { id: 'salt-or-polymorph', label: 'Salt / Polymorph' },
  { id: 'composition', label: 'Composition' },
  { id: 'process', label: 'Process' },
  { id: 'method-of-use', label: 'Method of Use' },
];

interface PatentPageProps {
  patentNumber: string;
  summary: PatentSummary | null;
  parentDrug: DrugResult | null;
  detail: PatentDetail | null;
  isLoading: boolean;
  error: string | null;
  fromCache: boolean;
  cachedAt: number | null;
  onBackToDrug: () => void;
  onBackToSearch: () => void;
  onRegenerate: () => void;
  onInspectFamilyPatent: (memberNumber: string, country: string) => void;
}

export function PatentPage({
  patentNumber,
  summary,
  parentDrug,
  detail,
  isLoading,
  error,
  fromCache,
  cachedAt,
  onBackToDrug,
  onBackToSearch,
  onRegenerate,
  onInspectFamilyPatent,
}: PatentPageProps) {
  const [activeTab, setActiveTab] = useState<PatentTab>('procedure');
  const [claimFilter, setClaimFilter] = useState<string>('all');
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);
  const [showChecklist, setShowChecklist] = useState<boolean>(false);

  const effectiveCountry = detail?.country ?? summary?.country ?? '';
  const effectiveNumber = detail?.number ?? patentNumber;

  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>(() =>
    loadVerificationState('patent', effectiveNumber)
  );

  useEffect(() => {
    setCheckedMap(loadVerificationState('patent', effectiveNumber));
  }, [effectiveNumber]);

  const verifiedCount = useMemo(
    () =>
      PATENT_VERIFICATION_ITEMS.filter((item) => Boolean(checkedMap[item.id]))
        .length,
    [checkedMap]
  );

  // Deterministic app-calculated nominal expiry (filing + 20 years), NEVER from AI
  const nominalExpiry = useMemo(
    () => calculateNominalExpiry(detail?.filingDate ?? summary?.filingDate),
    [detail?.filingDate, summary?.filingDate]
  );

  // Deterministic verification links built purely from patent number, NEVER from AI
  const verifyLinks = useMemo(
    () => buildVerifyLinks(effectiveNumber, effectiveCountry),
    [effectiveNumber, effectiveCountry]
  );

  const patentTimeline = useMemo(
    () => (detail ? buildPatentTimeline(detail) : []),
    [detail]
  );

  const processClaimObjects = useMemo(() => {
    if (!detail) return [];
    const processSet = new Set(detail.processClaims ?? []);
    return detail.claims.filter(
      (c) => processSet.has(c.number) || c.category === 'process'
    );
  }, [detail]);

  const filteredClaims = useMemo(() => {
    if (!detail) return [];
    if (claimFilter === 'all') return detail.claims;
    return detail.claims.filter(
      (c) => c.category.toLowerCase() === claimFilter
    );
  }, [detail, claimFilter]);

  const patentAccuracy = useMemo(() => {
    if (typeof detail?.accuracyScore === 'number') return detail.accuracyScore;
    if (typeof summary?.accuracyScore === 'number') return summary.accuracyScore;
    const conf = detail?.confidence ?? summary?.confidence;
    if (conf === 'high') return 85;
    if (conf === 'medium') return 65;
    return 40;
  }, [detail, summary]);

  // Combine NDA numbers from patent detail and parent drug context (deduplicated)
  const listedNdaNumbers = useMemo(() => {
    const set = new Set<string>();
    for (const n of detail?.ndaNumbers ?? []) {
      if (n) set.add(n);
    }
    if (set.size === 0 && effectiveCountry.toUpperCase() === 'US') {
      for (const n of parentDrug?.ndaNumbers ?? []) {
        if (n) set.add(n);
      }
    }
    return Array.from(set);
  }, [detail?.ndaNumbers, parentDrug?.ndaNumbers, effectiveCountry]);

  const handleCopyVerifyNumber = async (id: string, num: string) => {
    try {
      await navigator.clipboard.writeText(num);
      setCopiedLinkId(id);
      setTimeout(() => setCopiedLinkId(null), 1600);
    } catch {
      // Clipboard may be unavailable
    }
  };

  const handleToggleCheck = (itemId: string) => {
    setCheckedMap(toggleVerificationItem('patent', effectiveNumber, itemId));
  };

  const handleResetChecks = () => {
    setCheckedMap(resetVerificationState('patent', effectiveNumber));
  };

  const tabs: Array<{ id: PatentTab; label: string; count?: number }> = [
    {
      id: 'procedure',
      label: 'Procedure of Creation',
      count: detail
        ? detail.examples.length + processClaimObjects.length
        : undefined,
    },
    { id: 'claims', label: 'Claims', count: detail?.claims.length },
    { id: 'family', label: 'Family', count: detail?.family.length },
    { id: 'timeline', label: 'Timeline', count: patentTimeline.length || undefined },
    { id: 'verify', label: 'Verify Links', count: verifyLinks.length },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      {/* Breadcrumb & Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          {parentDrug ? (
            <button
              type="button"
              onClick={onBackToDrug}
              className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium text-slate-600 transition-colors hover:text-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:text-slate-400 dark:hover:text-teal-300"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span className="capitalize">{parentDrug.genericName}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onBackToSearch}
              className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium text-slate-600 transition-colors hover:text-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:text-slate-400 dark:hover:text-teal-300"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to Search</span>
            </button>
          )}
          <span className="text-slate-300 dark:text-slate-700">/</span>
          <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
            {effectiveNumber}
          </span>
        </div>

        {detail && (
          <ActionToolbar
            fromCache={fromCache}
            cachedAt={cachedAt}
            isRefreshing={isLoading}
            onRegenerate={onRegenerate}
            onExportJSON={() => exportPatentAsJSON(detail)}
            onExportCSV={() => exportPatentAsCSV(detail)}
          />
        )}
      </div>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <p>{error}</p>
          <button
            type="button"
            onClick={onRegenerate}
            className="whitespace-nowrap rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading State */}
      {isLoading && !detail && (
        <ResearchLoadingState stages={PATENT_RESEARCH_STAGES} variant="patent" />
      )}

      {detail && (
        <>
          {/* Mandatory AI Data Banner */}
          <AiDataBanner dataAsOf={detail.dataAsOf} />

          {/* Patent Overview Header */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/90">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="font-mono text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50">
                    {detail.number}
                  </h1>
                  <ConfidenceIndicator
                    level={detail.confidence}
                    accuracyScore={patentAccuracy}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                  <span>{formatCountryName(detail.country)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatPatentType(detail.type)}</span>
                  <span aria-hidden="true">·</span>
                  <StatusLabel status={detail.status} />
                </div>
              </div>

              <a
                href={verifyLinks[0]?.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-teal-600/40 bg-teal-50 px-3.5 text-xs font-semibold text-teal-800 transition-colors hover:bg-teal-100 dark:border-teal-500/40 dark:bg-teal-950/50 dark:text-teal-300 dark:hover:bg-teal-900/60"
              >
                <span>Open on Google Patents</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>

            {detail.title && (
              <h2 className="mt-4 text-lg font-semibold leading-snug text-slate-900 dark:text-slate-100">
                {detail.title}
              </h2>
            )}

            {detail.abstract && (
              <p className="mt-2.5 max-w-4xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {detail.abstract}
              </p>
            )}

            {/* Accuracy Rating & Verification Progress */}
            <div className="mt-5">
              <AccuracyRatingBar
                score={patentAccuracy}
                rationale={detail.accuracyRationale}
                verifiedCount={verifiedCount}
                totalChecks={PATENT_VERIFICATION_ITEMS.length}
                onOpenChecklist={() => setShowChecklist((prev) => !prev)}
              />
            </div>

            {(detail.assignees.length > 0 || detail.inventors.length > 0) && (
              <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 text-xs sm:grid-cols-2 dark:border-slate-800">
                <div>
                  <span className="font-medium text-slate-500 dark:text-slate-400">
                    Assignee(s)
                  </span>
                  <p className="mt-1 text-sm text-slate-800 dark:text-slate-200">
                    {detail.assignees.length > 0
                      ? detail.assignees.join('; ')
                      : 'Not known'}
                  </p>
                </div>
                <div>
                  <span className="font-medium text-slate-500 dark:text-slate-400">
                    Inventor(s)
                  </span>
                  <p className="mt-1 text-sm text-slate-800 dark:text-slate-200">
                    {detail.inventors.length > 0
                      ? detail.inventors.join(', ')
                      : 'Not known'}
                  </p>
                </div>
              </div>
            )}
          </section>

          {/* Collapsible Patent Verification Checklist */}
          {showChecklist && (
            <VerificationChecklistPanel
              title={`Primary-Source Verification Checklist · ${detail.number}`}
              subtitle="Confirm each item against the official patent document to validate 100% accuracy before relying on claims, dates, or disclosed procedures."
              items={PATENT_VERIFICATION_ITEMS}
              checkedMap={checkedMap}
              onToggle={handleToggleCheck}
              onReset={handleResetChecks}
              verifyActionLabel="Open Official Verify Links"
              onVerifyAction={() => setActiveTab('verify')}
            />
          )}

          {/* Two Side-by-Side Balanced Cards: Unique Identifiers & Key Dates */}
          <section className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-2">
            {/* Unique Identifiers Card */}
            <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/90">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Unique Identifiers
              </h3>
              <dl className="mt-4 divide-y divide-slate-100 text-sm dark:divide-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Publication / Patent Number
                  </dt>
                  <dd className="text-slate-900 dark:text-slate-100">
                    <CopyableMono value={detail.number} />
                  </dd>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Application Number
                  </dt>
                  <dd className="text-slate-900 dark:text-slate-100">
                    {detail.applicationNumber ? (
                      <CopyableMono value={detail.applicationNumber} />
                    ) : (
                      <span className="text-xs text-slate-400">Not known</span>
                    )}
                  </dd>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Patent Family ID
                  </dt>
                  <dd className="text-slate-900 dark:text-slate-100">
                    {detail.familyId ? (
                      <CopyableMono value={detail.familyId} />
                    ) : (
                      <span className="text-xs text-slate-400">Not known</span>
                    )}
                  </dd>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    CAS Registry Number
                  </dt>
                  <dd className="text-slate-900 dark:text-slate-100">
                    {detail.casNumber || parentDrug?.casNumber ? (
                      <CopyableMono
                        value={(detail.casNumber || parentDrug?.casNumber)!}
                      />
                    ) : (
                      <span className="text-xs text-slate-400">Not known</span>
                    )}
                  </dd>
                </div>

                <div className="flex flex-col gap-1.5 py-2.5 sm:flex-row sm:items-start sm:justify-between">
                  <dt className="shrink-0 text-xs font-medium text-slate-500 dark:text-slate-400">
                    Priority Number(s)
                  </dt>
                  <dd className="text-right font-mono text-xs text-slate-800 dark:text-slate-200">
                    {detail.priorityNumbers.length > 0 ? (
                      <div className="flex flex-wrap justify-end gap-x-2 gap-y-1">
                        {detail.priorityNumbers.map((pr, idx) => (
                          <span key={pr}>
                            {pr}
                            {idx < detail.priorityNumbers.length - 1 ? ',' : ''}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="font-sans text-slate-400">Not known</span>
                    )}
                  </dd>
                </div>

                <div className="flex flex-col gap-1.5 py-2.5 sm:flex-row sm:items-start sm:justify-between">
                  <dt className="shrink-0 text-xs font-medium text-slate-500 dark:text-slate-400">
                    CPC Codes
                  </dt>
                  <dd className="text-right font-mono text-xs text-slate-800 dark:text-slate-200">
                    {detail.cpc.length > 0 ? (
                      <div className="flex flex-wrap justify-end gap-x-2.5 gap-y-1">
                        {detail.cpc.map((code) => (
                          <span key={code}>{code}</span>
                        ))}
                      </div>
                    ) : (
                      <span className="font-sans text-slate-400">Not known</span>
                    )}
                  </dd>
                </div>

                <div className="flex flex-col gap-1.5 py-2.5 sm:flex-row sm:items-start sm:justify-between">
                  <dt className="shrink-0 text-xs font-medium text-slate-500 dark:text-slate-400">
                    FDA NDA Numbers Listing It
                  </dt>
                  <dd className="text-right font-mono text-xs text-slate-800 dark:text-slate-200">
                    {listedNdaNumbers.length > 0 ? (
                      <div className="flex flex-wrap justify-end gap-2">
                        {listedNdaNumbers.map((nda) => (
                          <CopyableMono key={nda} value={nda} />
                        ))}
                      </div>
                    ) : (
                      <span className="font-sans text-slate-400">
                        Not applicable / Not known
                      </span>
                    )}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Key Dates Card */}
            <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/90">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Key Dates
              </h3>
              <dl className="mt-4 divide-y divide-slate-100 text-sm dark:divide-slate-800">
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Priority Date
                  </dt>
                  <dd className="font-mono text-sm tabular-nums text-slate-900 dark:text-slate-100">
                    {detail.priorityDate || (
                      <span className="font-sans text-xs text-slate-400">
                        Not known
                      </span>
                    )}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Filing Date
                  </dt>
                  <dd className="font-mono text-sm tabular-nums text-slate-900 dark:text-slate-100">
                    {detail.filingDate || (
                      <span className="font-sans text-xs text-slate-400">
                        Not known
                      </span>
                    )}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Publication Date
                  </dt>
                  <dd className="font-mono text-sm tabular-nums text-slate-900 dark:text-slate-100">
                    {detail.publicationDate || (
                      <span className="font-sans text-xs text-slate-400">
                        Not known
                      </span>
                    )}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Grant Date
                  </dt>
                  <dd className="font-mono text-sm tabular-nums text-slate-900 dark:text-slate-100">
                    {detail.grantDate || (
                      <span className="font-sans text-xs text-slate-400">
                        Not known / Pending
                      </span>
                    )}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Nominal Expiry (Filing + 20y)
                    <span className="ml-1.5 text-[11px] font-normal text-teal-700 dark:text-teal-400">
                      Calculated
                    </span>
                  </dt>
                  <dd className="font-mono text-sm font-medium tabular-nums text-slate-900 dark:text-slate-100">
                    {nominalExpiry || (
                      <span className="font-sans text-xs font-normal text-slate-400">
                        Requires filing date
                      </span>
                    )}
                  </dd>
                </div>

                <div className="flex flex-col gap-1 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Reported Expiry Date
                    </dt>
                    <dd className="font-mono text-sm font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                      {detail.expiryDate || (
                        <span className="font-sans text-xs font-normal text-slate-400">
                          Not known
                        </span>
                      )}
                    </dd>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {detail.extensions
                      ? `Term Extension / Exclusivity: ${detail.extensions}`
                      : 'No patent term extension (PTE/PTA/SPC) or pediatric extension confirmed.'}
                  </p>
                </div>
              </dl>
            </div>
          </section>

          {/* Patent Detail Tabs */}
          <div
            role="tablist"
            aria-label="Patent detail sections"
            className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800"
          >
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 border-b-2 px-4 py-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 ${
                    isActive
                      ? 'border-teal-600 text-teal-700 dark:border-teal-400 dark:text-teal-300'
                      : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:text-slate-200'
                  }`}
                >
                  <span>{tab.label}</span>
                  {typeof tab.count === 'number' && (
                    <span className="font-mono text-xs tabular-nums text-slate-400 dark:text-slate-500">
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Tab a) Procedure of Creation */}
          {activeTab === 'procedure' && (
            <section className="space-y-8">
              {/* Process Disclosure Accuracy Note */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-300">
                <p className="max-w-3xl leading-relaxed">
                  Process summaries below reflect patent-literature disclosures
                  with calibrated confidence ratings (never guaranteed 100%
                  without verifying the published patent specification).
                </p>
                <button
                  type="button"
                  onClick={() => setActiveTab('verify')}
                  className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-teal-600/40 bg-teal-50 px-3 font-medium text-teal-800 transition-colors hover:bg-teal-100 dark:border-teal-500/40 dark:bg-teal-950/50 dark:text-teal-300 dark:hover:bg-teal-900/60"
                >
                  <span>Verify Full Patent PDF</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              {/* Process Claims First */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Process-of-Preparation Claims
                  </h3>
                  {detail.processClaims.length > 0 && (
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                      Claims: {detail.processClaims.join(', ')}
                    </span>
                  )}
                </div>

                {processClaimObjects.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-white px-5 py-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-400">
                    No process-of-preparation claims were confidently identified
                    in this patent.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/90">
                    {processClaimObjects.map((claim) => (
                      <div key={claim.number} className="p-5">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono font-semibold text-teal-700 dark:text-teal-400">
                            Claim {claim.number}
                          </span>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                            ·
                          </span>
                          <span className="text-slate-500 dark:text-slate-400">
                            {claim.dependsOn
                              ? `Depends on Claim ${claim.dependsOn}`
                              : 'Independent Process Claim'}
                          </span>
                        </div>
                        <p className="mt-2 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                          {claim.text}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Worked Examples */}
              <div className="space-y-4">
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Worked Examples Disclosed in Patent
                </h3>

                {detail.examples.length === 0 ? (
                  <div className="rounded-xl border border-slate-200 bg-white px-5 py-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900/80 dark:text-slate-400">
                    <FlaskConical className="mx-auto h-6 w-6 text-slate-400" />
                    <p className="mt-2">
                      Worked synthetic or formulation examples for this patent
                      are not known with sufficient confidence. Verify the full
                      specification using the Verify Links tab.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-5">
                    {detail.examples.map((ex, idx) => (
                      <article
                        key={`${ex.title}-${idx}`}
                        className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/90"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
                          <div>
                            <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                              {ex.title}
                            </h4>
                            <p className="mt-0.5 text-xs capitalize text-slate-500 dark:text-slate-400">
                              {ex.kind} example
                            </p>
                          </div>
                          <ConfidenceIndicator
                            level={ex.confidence}
                            accuracyScore={ex.accuracyScore}
                          />
                        </div>

                        {/* Parameter Readouts: Temperature, Duration, Yield */}
                        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
                          <div className="rounded-lg bg-slate-50 px-3.5 py-2.5 dark:bg-slate-950/60">
                            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              Temperature
                            </p>
                            <p className="mt-1 font-mono text-xs text-slate-800 dark:text-slate-200">
                              {ex.temperatures.length > 0
                                ? ex.temperatures.join(' · ')
                                : 'Not known'}
                            </p>
                          </div>
                          <div className="rounded-lg bg-slate-50 px-3.5 py-2.5 dark:bg-slate-950/60">
                            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              Time / Duration
                            </p>
                            <p className="mt-1 font-mono text-xs text-slate-800 dark:text-slate-200">
                              {ex.durations.length > 0
                                ? ex.durations.join(' · ')
                                : 'Not known'}
                            </p>
                          </div>
                          <div className="rounded-lg bg-slate-50 px-3.5 py-2.5 dark:bg-slate-950/60">
                            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              Yield
                            </p>
                            <p className="mt-1 font-mono text-xs text-slate-800 dark:text-slate-200">
                              {ex.yields.length > 0
                                ? ex.yields.join(' · ')
                                : 'Not known'}
                            </p>
                          </div>
                        </div>

                        {/* Numbered Steps */}
                        <ol className="mt-5 space-y-3">
                          {ex.steps.length === 0 ? (
                            <li className="text-sm text-slate-500 dark:text-slate-400">
                              Detailed steps not known.
                            </li>
                          ) : (
                            ex.steps.map((step, stepIdx) => (
                              <li
                                key={stepIdx}
                                className="flex items-start gap-3 text-sm leading-relaxed text-slate-700 dark:text-slate-300"
                              >
                                <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 font-mono text-xs font-semibold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                  {stepIdx + 1}
                                </span>
                                <span>{step}</span>
                              </li>
                            ))
                          )}
                        </ol>

                        {ex.verificationNote && (
                          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                            <span className="font-semibold text-slate-800 dark:text-slate-200">
                              Verification note:{' '}
                            </span>
                            {ex.verificationNote}
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </div>

              {/* Inline Patent Verification Checklist */}
              <VerificationChecklistPanel
                title={`Patent Verification Checklist · ${detail.number}`}
                subtitle="Check off items once confirmed against the official published specification or patent office register."
                items={PATENT_VERIFICATION_ITEMS}
                checkedMap={checkedMap}
                onToggle={handleToggleCheck}
                onReset={handleResetChecks}
                verifyActionLabel="Go to Verify Links"
                onVerifyAction={() => setActiveTab('verify')}
              />
            </section>
          )}

          {/* Tab b) Claims */}
          {activeTab === 'claims' && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
                {CLAIM_FILTERS.map((f) => {
                  const count =
                    f.id === 'all'
                      ? detail.claims.length
                      : detail.claims.filter(
                          (c) => c.category.toLowerCase() === f.id
                        ).length;
                  const active = claimFilter === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setClaimFilter(f.id)}
                      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-50'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      <span>{f.label}</span>
                      <span className="font-mono text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {filteredClaims.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-400">
                  <Scale className="mx-auto h-6 w-6 text-slate-400" />
                  <p className="mt-2">
                    No claims recorded in this category.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900/90">
                  {filteredClaims.map((claim) => (
                    <div key={claim.number} className="p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span className="font-mono text-sm font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                            Claim {claim.number}
                          </span>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                            ·
                          </span>
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {formatPatentType(claim.category)}
                          </span>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                            ·
                          </span>
                          <span className="text-slate-500 dark:text-slate-400">
                            {claim.dependsOn
                              ? `Dependent on Claim ${claim.dependsOn}`
                              : 'Independent'}
                          </span>
                        </div>
                      </div>
                      <p className="mt-2.5 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                        {claim.text}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Tab c) Family */}
          {activeTab === 'family' && (
            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/90">
              {detail.family.length === 0 ? (
                <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  <Globe className="mx-auto h-6 w-6 text-slate-400" />
                  <p className="mt-2">
                    No international family members were confidently identified.
                    Verify INPADOC family on Espacenet or Google Patents.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                        <th className="px-5 py-3">Patent / Publication Number</th>
                        <th className="px-5 py-3">Jurisdiction</th>
                        <th className="px-5 py-3">Publication Date</th>
                        <th className="px-5 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {detail.family.map((member, idx) => {
                        const gpLink = buildVerifyLinks(
                          member.number,
                          member.country
                        )[0];
                        return (
                          <tr
                            key={`${member.country}-${member.number}-${idx}`}
                            className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                          >
                            <td className="px-5 py-3.5 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                              {member.number}
                            </td>
                            <td className="px-5 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                              {formatCountryName(member.country)}
                            </td>
                            <td className="px-5 py-3.5 font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                              {member.publicationDate || '—'}
                            </td>
                            <td className="px-5 py-3.5 text-right">
                              <div className="inline-flex items-center gap-3">
                                <button
                                  type="button"
                                  onClick={() =>
                                    onInspectFamilyPatent(
                                      member.number,
                                      member.country
                                    )
                                  }
                                  className="whitespace-nowrap text-xs font-medium text-teal-700 hover:underline dark:text-teal-400"
                                >
                                  Inspect
                                </button>
                                <a
                                  href={gpLink.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                                >
                                  <span>Google Patents</span>
                                  <ArrowUpRight className="h-3 w-3" />
                                </a>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          {/* Tab d) Timeline */}
          {activeTab === 'timeline' && (
            <section>
              <VerticalTimeline items={patentTimeline} />
            </section>
          )}

          {/* Tab e) Verify Links */}
          {activeTab === 'verify' && (
            <section className="space-y-4">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Verification URLs below are constructed deterministically by the
                application from patent identifier{' '}
                <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
                  {effectiveNumber}
                </span>{' '}
                (not generated by AI).
              </p>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {verifyLinks.map((link) => (
                  <div
                    key={link.id}
                    className={`flex flex-col justify-between gap-4 rounded-xl border p-5 ${
                      link.primary
                        ? 'border-teal-300 bg-white dark:border-teal-800 dark:bg-slate-900'
                        : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/80'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {link.name}
                        </h4>
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {link.jurisdiction}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                        {link.description}
                      </p>
                      <p className="truncate pt-1 font-mono text-[11px] text-slate-400 dark:text-slate-500">
                        {link.url}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                          link.primary
                            ? 'bg-teal-600 text-white hover:bg-teal-700 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400'
                            : 'border border-slate-200 bg-slate-50 text-slate-800 hover:border-teal-500/50 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:text-teal-300'
                        }`}
                      >
                        <span>Open Registry</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </a>

                      {link.copyNumber && (
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyVerifyNumber(link.id, link.copyNumber!)
                          }
                          className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          {copiedLinkId === link.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                              <span>Copied {link.copyNumber}</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copy {link.copyNumber}</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Not Found Notice */}
          <NotFoundNotice items={detail.notFound} />
        </>
      )}
    </div>
  );
}
