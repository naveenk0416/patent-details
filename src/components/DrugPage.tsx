import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpDown,
  ChevronRight,
  FlaskConical,
  Search,
} from 'lucide-react';
import {
  DRUG_VERIFICATION_ITEMS,
  loadVerificationState,
  resetVerificationState,
  toggleVerificationItem,
} from '../services/VerificationStore';
import type { DrugResult, PatentSummary } from '../types/patent';
import { exportDrugAsCSV, exportDrugAsJSON } from '../utils/exportUtils';
import {
  buildDrugTimeline,
  formatCountryName,
  formatPatentType,
  getDistinctCountries,
  getLatestDate,
  isFutureDate,
} from '../utils/patentUtils';
import {
  AccuracyRatingBar,
  ActionToolbar,
  AiDataBanner,
  ConfidenceIndicator,
  CopyableMono,
  NotFoundNotice,
  StatusLabel,
  VerificationChecklistPanel,
  VerticalTimeline,
} from './SharedUI';

type DrugTab =
  | 'patents'
  | 'process-summary'
  | 'exclusivities'
  | 'timeline'
  | 'by-country';
type SortField = 'number' | 'country' | 'filingDate' | 'expiryDate';

interface DrugPageProps {
  drug: DrugResult;
  fromCache: boolean;
  cachedAt: number | null;
  isRefreshing: boolean;
  onBackToSearch: () => void;
  onRegenerate: () => void;
  onSelectPatent: (patent: PatentSummary) => void;
}

const PRIMARY_COUNTRIES = ['US', 'EP', 'WO', 'IN'] as const;

export function DrugPage({
  drug,
  fromCache,
  cachedAt,
  isRefreshing,
  onBackToSearch,
  onRegenerate,
  onSelectPatent,
}: DrugPageProps) {
  const [activeTab, setActiveTab] = useState<DrugTab>('patents');
  const [countryFilter, setCountryFilter] = useState<string>('ALL');
  const [tableQuery, setTableQuery] = useState<string>('');
  const [sortField, setSortField] = useState<SortField>('expiryDate');
  const [sortAsc, setSortAsc] = useState<boolean>(false);
  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>(() =>
    loadVerificationState('drug', drug.genericName)
  );

  useEffect(() => {
    setCheckedMap(loadVerificationState('drug', drug.genericName));
  }, [drug.genericName]);

  const verifiedCount = useMemo(
    () =>
      DRUG_VERIFICATION_ITEMS.filter((item) => Boolean(checkedMap[item.id]))
        .length,
    [checkedMap]
  );

  const distinctCountries = useMemo(
    () => getDistinctCountries(drug.patents),
    [drug.patents]
  );

  const latestPatentExpiry = useMemo(
    () => getLatestDate(drug.patents.map((p) => p.expiryDate)),
    [drug.patents]
  );

  const latestExclusivityExpiry = useMemo(
    () => getLatestDate(drug.exclusivities.map((e) => e.expiry)),
    [drug.exclusivities]
  );

  const timelineItems = useMemo(() => buildDrugTimeline(drug), [drug]);

  const portfolioAccuracy = useMemo(() => {
    if (typeof drug.accuracyScore === 'number') return drug.accuracyScore;
    if (drug.patents.length === 0) return 65;
    const sum = drug.patents.reduce(
      (acc, p) =>
        acc +
        (typeof p.accuracyScore === 'number'
          ? p.accuracyScore
          : p.confidence === 'high'
            ? 85
            : p.confidence === 'medium'
              ? 65
              : 40),
      0
    );
    return Math.round(sum / drug.patents.length);
  }, [drug.accuracyScore, drug.patents]);

  const processRelatedPatents = useMemo(
    () =>
      drug.patents.filter(
        (p) =>
          p.type === 'process' ||
          p.type === 'salt-or-polymorph' ||
          p.type === 'composition'
      ),
    [drug.patents]
  );

  const filteredPatents = useMemo(() => {
    const q = tableQuery.trim().toLowerCase();
    const list = drug.patents.filter((p) => {
      if (countryFilter !== 'ALL' && p.country.toUpperCase() !== countryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        p.number.toLowerCase().includes(q) ||
        (p.title ?? '').toLowerCase().includes(q) ||
        p.type.toLowerCase().includes(q) ||
        p.country.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      const av = (a[sortField] ?? '') as string;
      const bv = (b[sortField] ?? '') as string;
      if (!av && !bv) return 0;
      if (!av) return 1;
      if (!bv) return -1;
      return sortAsc ? av.localeCompare(bv) : bv.localeCompare(av);
    });
  }, [drug.patents, countryFilter, tableQuery, sortField, sortAsc]);

  const groupedByCountry = useMemo(() => {
    const map = new Map<string, PatentSummary[]>();
    for (const code of PRIMARY_COUNTRIES) {
      map.set(code, []);
    }
    for (const p of drug.patents) {
      const code = (p.country || 'OTHER').toUpperCase();
      if (!map.has(code)) {
        map.set(code, []);
      }
      map.get(code)!.push(p);
    }
    return Array.from(map.entries());
  }, [drug.patents]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(field === 'number' || field === 'country');
    }
  };

  const handleOpenPatentByNumber = (patentNumber: string) => {
    const cleanTarget = patentNumber.replace(/[\s,]/g, '').toLowerCase();
    const found = drug.patents.find(
      (p) => p.number.replace(/[\s,]/g, '').toLowerCase() === cleanTarget
    );
    if (found) {
      onSelectPatent(found);
      return;
    }
    const inferredCountry = patentNumber.trim().toUpperCase().slice(0, 2);
    onSelectPatent({
      number: patentNumber,
      country: ['US', 'EP', 'WO', 'IN'].includes(inferredCountry)
        ? inferredCountry
        : 'US',
      type: 'process',
      title: null,
      filingDate: null,
      priorityDate: null,
      grantDate: null,
      expiryDate: null,
      status: 'unknown',
      confidence: 'medium',
    });
  };

  const handleToggleCheck = (itemId: string) => {
    setCheckedMap(toggleVerificationItem('drug', drug.genericName, itemId));
  };

  const handleResetChecks = () => {
    setCheckedMap(resetVerificationState('drug', drug.genericName));
  };

  const processRouteCount = drug.processOverview?.routes?.length ?? 0;

  const tabs: Array<{ id: DrugTab; label: string; count?: number }> = [
    { id: 'patents', label: 'Patents', count: drug.patents.length },
    {
      id: 'process-summary',
      label: 'Process Summary',
      count: processRouteCount || processRelatedPatents.length,
    },
    {
      id: 'exclusivities',
      label: 'Exclusivities',
      count: drug.exclusivities.length,
    },
    { id: 'timeline', label: 'Timeline', count: timelineItems.length },
    { id: 'by-country', label: 'By Country', count: distinctCountries.length },
  ];

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      {/* Breadcrumb & Actions Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBackToSearch}
          className="inline-flex items-center gap-1.5 whitespace-nowrap text-sm font-medium text-slate-600 transition-colors hover:text-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:text-slate-400 dark:hover:text-teal-300"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Search</span>
        </button>

        <ActionToolbar
          fromCache={fromCache}
          cachedAt={cachedAt}
          isRefreshing={isRefreshing}
          onRegenerate={onRegenerate}
          onExportJSON={() => exportDrugAsJSON(drug)}
          onExportCSV={() => exportDrugAsCSV(drug)}
        />
      </div>

      {/* Mandatory AI Data Banner */}
      <AiDataBanner dataAsOf={drug.dataAsOf} />

      {/* Drug Header */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/90">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
          <div className="space-y-2">
            <h1 className="text-2xl font-bold capitalize tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50">
              {drug.genericName}
            </h1>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-slate-600 dark:text-slate-400">
              {drug.brandNames.length > 0 && (
                <>
                  <span className="font-medium text-teal-700 dark:text-teal-400">
                    {drug.brandNames.join(', ')}
                  </span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span>{drug.company || 'Company not known'}</span>
              {drug.fdaApprovalDate && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    FDA Approved{' '}
                    <span className="font-mono text-slate-800 dark:text-slate-200">
                      {drug.fdaApprovalDate}
                    </span>
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-slate-500 dark:text-slate-400">
                CAS Number:
              </span>
              {drug.casNumber ? (
                <CopyableMono
                  value={drug.casNumber}
                  className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                />
              ) : (
                <span className="font-mono text-slate-400 dark:text-slate-500">
                  Not known
                </span>
              )}
            </div>

            {drug.ndaNumbers.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-slate-500 dark:text-slate-400">
                  US FDA NDA:
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {drug.ndaNumbers.map((nda) => (
                    <CopyableMono
                      key={nda}
                      value={nda}
                      className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Drug Synopsis */}
        <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
          <h2 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            Synopsis
          </h2>
          <p className="mt-1.5 max-w-4xl text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            {drug.synopsis ||
              'No clinical or pharmaceutical synopsis was returned for this entry. Click Regenerate to refresh.'}
          </p>
        </div>

        {/* Calibrated Accuracy Rating & Verification Progress */}
        <div className="mt-5">
          <AccuracyRatingBar
            score={portfolioAccuracy}
            rationale={drug.accuracyRationale}
            verifiedCount={verifiedCount}
            totalChecks={DRUG_VERIFICATION_ITEMS.length}
            onOpenChecklist={() => setActiveTab('process-summary')}
          />
        </div>

        {/* 4 Stat Tiles */}
        <div className="mt-6 grid grid-cols-2 gap-4 border-t border-slate-100 pt-6 lg:grid-cols-4 dark:border-slate-800">
          <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Patents Identified
            </p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
              {drug.patents.length}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Latest Patent Expiry
            </p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
              {latestPatentExpiry || 'Not known'}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Latest Regulatory Exclusivity
            </p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
              {latestExclusivityExpiry || 'None known'}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Countries Covered
            </p>
            <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
              {distinctCountries.length}
              {distinctCountries.length > 0 && (
                <span className="ml-2 text-xs font-normal text-slate-500 dark:text-slate-400">
                  {distinctCountries.join(' · ')}
                </span>
              )}
            </p>
          </div>
        </div>
      </section>

      {/* Tab Navigation */}
      <div
        role="tablist"
        aria-label="Drug patent views"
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

      {/* Tab Panel: Patents */}
      {activeTab === 'patents' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
              {['ALL', 'US', 'EP', 'WO', 'IN'].map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setCountryFilter(code)}
                  className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                    countryFilter === code
                      ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-slate-50'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {code === 'ALL' ? 'All Jurisdictions' : code}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={tableQuery}
                onChange={(e) => setTableQuery(e.target.value)}
                placeholder="Filter patents…"
                aria-label="Filter patents table"
                className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/90">
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('number')}
                        className="inline-flex items-center gap-1 whitespace-nowrap hover:text-slate-900 dark:hover:text-slate-200"
                      >
                        <span>Patent Number</span>
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('country')}
                        className="inline-flex items-center gap-1 whitespace-nowrap hover:text-slate-900 dark:hover:text-slate-200"
                      >
                        <span>Country</span>
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-4 py-3 whitespace-nowrap">Type</th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('filingDate')}
                        className="inline-flex items-center gap-1 whitespace-nowrap hover:text-slate-900 dark:hover:text-slate-200"
                      >
                        <span>Filing Date</span>
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleSort('expiryDate')}
                        className="inline-flex items-center gap-1 whitespace-nowrap hover:text-slate-900 dark:hover:text-slate-200"
                      >
                        <span>Expiry Date</span>
                        <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-4 py-3 whitespace-nowrap">Status</th>
                    <th className="px-4 py-3 whitespace-nowrap">
                      Confidence &amp; Accuracy
                    </th>
                    <th className="px-3 py-3 text-right">
                      <span className="sr-only">Open</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredPatents.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400"
                      >
                        No patents match the selected filters.
                      </td>
                    </tr>
                  ) : (
                    filteredPatents.map((patent) => (
                      <tr
                        key={`${patent.country}-${patent.number}`}
                        onClick={() => onSelectPatent(patent)}
                        className="group cursor-pointer transition-colors hover:bg-teal-50/40 dark:hover:bg-teal-950/20"
                      >
                        <td className="px-4 py-3.5 align-top">
                          <div className="font-mono text-sm font-semibold text-teal-700 group-hover:underline dark:text-teal-400">
                            {patent.number}
                          </div>
                          {patent.title && (
                            <p className="mt-0.5 max-w-xs truncate text-xs text-slate-500 dark:text-slate-400">
                              {patent.title}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3.5 align-top font-mono text-xs font-medium text-slate-700 dark:text-slate-300">
                          {patent.country}
                        </td>
                        <td className="px-4 py-3.5 align-top whitespace-nowrap text-xs text-slate-700 dark:text-slate-300">
                          {formatPatentType(patent.type)}
                        </td>
                        <td className="px-4 py-3.5 align-top font-mono text-xs tabular-nums text-slate-600 dark:text-slate-300">
                          {patent.filingDate || '—'}
                        </td>
                        <td className="px-4 py-3.5 align-top font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100">
                          {patent.expiryDate || '—'}
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <StatusLabel status={patent.status} />
                        </td>
                        <td className="px-4 py-3.5 align-top">
                          <ConfidenceIndicator
                            level={patent.confidence}
                            accuracyScore={patent.accuracyScore}
                          />
                        </td>
                        <td className="px-3 py-3.5 align-top text-right">
                          <ChevronRight className="ml-auto h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-teal-600 dark:group-hover:text-teal-400" />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Select any patent row to inspect unique identifiers, key dates,
            process-of-preparation examples, claims, family, and official
            verification links.
          </p>
        </section>
      )}

      {/* Tab Panel: Process Summary & Verification Checklist */}
      {activeTab === 'process-summary' && (
        <section className="space-y-6">
          {/* Patent-Disclosed Process Overview Card */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/90">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Patent-Disclosed Process &amp; Formulation Landscape
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  High-level bibliographic summary of process-of-preparation,
                  polymorph/salt, and formulation patents disclosed for{' '}
                  <span className="capitalize">{drug.genericName}</span>.
                </p>
              </div>
              {drug.processOverview && (
                <ConfidenceIndicator
                  level={
                    drug.processOverview.overallAccuracyScore >= 80
                      ? 'high'
                      : drug.processOverview.overallAccuracyScore >= 55
                        ? 'medium'
                        : 'low'
                  }
                  accuracyScore={drug.processOverview.overallAccuracyScore}
                />
              )}
            </div>

            {drug.processOverview?.summary ? (
              <div className="mt-4 space-y-3">
                <p className="max-w-4xl text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  {drug.processOverview.summary}
                </p>
                <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    Accuracy note:{' '}
                  </span>
                  {drug.processOverview.accuracyRationale}
                </p>
              </div>
            ) : (
              <div className="mt-4 flex items-center gap-3 text-sm text-slate-500 dark:text-slate-400">
                <FlaskConical className="h-5 w-5 shrink-0 text-slate-400" />
                <span>
                  No high-level process patent overview was returned for this
                  drug. Click Regenerate or open a specific patent below to
                  inspect its Procedure of Creation tab.
                </span>
              </div>
            )}
          </div>

          {/* Disclosed Routes & Formulation Patent Cards */}
          {drug.processOverview?.routes &&
            drug.processOverview.routes.length > 0 && (
              <div className="space-y-4">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Disclosed Patent Routes &amp; Formulation Disclosures
                </h3>
                <div className="space-y-4">
                  {drug.processOverview.routes.map((route, idx) => (
                    <article
                      key={`${route.title}-${idx}`}
                      className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/90"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
                        <div className="space-y-1">
                          <h4 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                            {route.title}
                          </h4>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                            <span className="capitalize">
                              {route.kind.replace(/-/g, ' ')} disclosure
                            </span>
                            {route.patentNumbers.length > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>Patents:</span>
                                {route.patentNumbers.map((num) => (
                                  <button
                                    key={num}
                                    type="button"
                                    onClick={() =>
                                      handleOpenPatentByNumber(num)
                                    }
                                    className="font-mono font-medium text-teal-700 underline-offset-4 hover:underline dark:text-teal-400"
                                  >
                                    {num}
                                  </button>
                                ))}
                              </>
                            )}
                          </div>
                        </div>

                        <ConfidenceIndicator
                          level={route.confidence}
                          accuracyScore={route.accuracyScore}
                        />
                      </div>

                      <p className="mt-4 text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                        {route.summary}
                      </p>

                      {route.keyStages.length > 0 && (
                        <div className="mt-4">
                          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                            Key Disclosed Stages (from Patent Claims / Abstract)
                          </p>
                          <ol className="mt-2 space-y-2">
                            {route.keyStages.map((stage, stageIdx) => (
                              <li
                                key={stageIdx}
                                className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300"
                              >
                                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded bg-slate-100 font-mono text-[11px] font-semibold tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                  {stageIdx + 1}
                                </span>
                                <span>{stage}</span>
                              </li>
                            ))}
                          </ol>
                        </div>
                      )}

                      {route.verificationNote && (
                        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            Verify in patent PDF:{' '}
                          </span>
                          {route.verificationNote}
                        </div>
                      )}
                    </article>
                  ))}
                </div>
              </div>
            )}

          {/* Explicit Limitations / Gaps */}
          {drug.processOverview?.limitations &&
            drug.processOverview.limitations.length > 0 && (
              <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/20 dark:text-amber-200">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
                    aria-hidden="true"
                  />
                  <div className="space-y-1.5">
                    <p className="font-semibold">
                      Known Limitations &amp; Why Manual Verification Is
                      Required
                    </p>
                    <ul className="list-disc space-y-1 pl-4">
                      {drug.processOverview.limitations.map((lim, i) => (
                        <li key={i} className="leading-relaxed">
                          {lim}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}

          {/* Interactive Drug Verification Checklist */}
          <VerificationChecklistPanel
            title="Drug Portfolio Verification Checklist"
            subtitle="AI accuracy ratings reflect training-data confidence (< 100%). Use this checklist to track primary-source confirmation against FDA Orange Book, USPTO, EPO, WIPO, and InPASS."
            items={DRUG_VERIFICATION_ITEMS}
            checkedMap={checkedMap}
            onToggle={handleToggleCheck}
            onReset={handleResetChecks}
            verifyActionLabel="Browse Patents Table"
            onVerifyAction={() => setActiveTab('patents')}
          />
        </section>
      )}

      {/* Tab Panel: Exclusivities */}
      {activeTab === 'exclusivities' && (
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/90">
          {drug.exclusivities.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No US FDA Orange Book regulatory exclusivities were confidently
              identified for this drug.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                    <th className="px-5 py-3 whitespace-nowrap">
                      US FDA Exclusivity Code
                    </th>
                    <th className="px-5 py-3">Meaning</th>
                    <th className="px-5 py-3 whitespace-nowrap">Expiry Date</th>
                    <th className="px-5 py-3 whitespace-nowrap">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {drug.exclusivities.map((ex, idx) => {
                    const active = isFutureDate(ex.expiry);
                    return (
                      <tr key={`${ex.code}-${idx}`}>
                        <td className="px-5 py-3.5 font-mono text-sm font-semibold text-teal-700 dark:text-teal-400">
                          {ex.code}
                        </td>
                        <td className="px-5 py-3.5 text-sm text-slate-700 dark:text-slate-300">
                          {ex.meaning}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-xs tabular-nums text-slate-900 dark:text-slate-100">
                          {ex.expiry || 'Not known'}
                        </td>
                        <td className="px-5 py-3.5 text-xs font-medium">
                          {ex.expiry ? (
                            <span
                              className={
                                active
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-slate-500 dark:text-slate-400'
                              }
                            >
                              {active ? 'Active' : 'Expired'}
                            </span>
                          ) : (
                            <span className="text-slate-400">Unknown</span>
                          )}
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

      {/* Tab Panel: Timeline */}
      {activeTab === 'timeline' && (
        <section>
          <VerticalTimeline
            items={timelineItems}
            onSelectPatent={handleOpenPatentByNumber}
          />
        </section>
      )}

      {/* Tab Panel: By Country */}
      {activeTab === 'by-country' && (
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {groupedByCountry.map(([code, list]) => (
            <div
              key={code}
              className="flex flex-col rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900/90"
            >
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {formatCountryName(code)}
                </h3>
                <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {list.length} {list.length === 1 ? 'patent' : 'patents'}
                </span>
              </div>

              {list.length === 0 ? (
                <div className="px-5 py-8 text-sm text-slate-500 dark:text-slate-400">
                  No patents confidently identified in {formatCountryName(code)}.
                </div>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {list.map((patent) => (
                    <li key={`${code}-${patent.number}`}>
                      <button
                        type="button"
                        onClick={() => onSelectPatent(patent)}
                        className="flex w-full items-start justify-between gap-4 px-5 py-3.5 text-left transition-colors hover:bg-teal-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-500 dark:hover:bg-teal-950/20"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-semibold text-teal-700 dark:text-teal-400">
                              {patent.number}
                            </span>
                            <span className="text-xs text-slate-400">·</span>
                            <span className="text-xs text-slate-600 dark:text-slate-300">
                              {formatPatentType(patent.type)}
                            </span>
                          </div>
                          {patent.title && (
                            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                              {patent.title}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <span>
                              Expiry:{' '}
                              <span className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                                {patent.expiryDate || '—'}
                              </span>
                            </span>
                            <span aria-hidden="true">·</span>
                            <StatusLabel status={patent.status} />
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center gap-2 pt-0.5">
                          <ConfidenceIndicator
                            level={patent.confidence}
                            accuracyScore={patent.accuracyScore}
                          />
                          <ChevronRight className="h-4 w-4 text-slate-400" />
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </section>
      )}

      {/* Not Found Notice */}
      <NotFoundNotice items={drug.notFound} />
    </div>
  );
}
