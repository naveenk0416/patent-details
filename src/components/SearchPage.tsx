import { type FormEvent, useMemo } from 'react';
import {
  ArrowRight,
  Clock,
  FileSearch,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  CachedSearchSummary,
  DrugResult,
  DrugSearchResponse,
} from '../types/patent';
import {
  detectQueryType,
  formatRelativeCacheAge,
  getDistinctCountries,
  getLatestDate,
  getQueryTypeLabel,
} from '../utils/patentUtils';
import { AiDataBanner, ResearchLoadingState } from './SharedUI';

const EXAMPLE_QUERIES = [
  { label: 'sitagliptin', hint: 'Generic' },
  { label: 'apixaban', hint: 'Generic' },
  { label: 'US 7,326,708', hint: 'US Patent' },
  { label: 'Januvia', hint: 'Brand' },
];

const DRUG_RESEARCH_STAGES = [
  'Identifying active moiety, brand names, and NDA records…',
  'Analysing US patents and FDA Orange Book listings…',
  'Reviewing European (EPO) and WIPO/PCT filings…',
  'Checking Indian Patent Office records…',
  'Compiling expiry dates, statuses, and regulatory exclusivities…',
];

interface SearchPageProps {
  query: string;
  onQueryChange: (val: string) => void;
  onSubmitSearch: (searchTerm: string, forceRefresh?: boolean) => void;
  isLoading: boolean;
  error: string | null;
  searchResponse: DrugSearchResponse | null;
  fromCache: boolean;
  cachedAt: number | null;
  recentSearches: CachedSearchSummary[];
  onRemoveCached: (query: string) => void;
  onSelectDrug: (drug: DrugResult) => void;
  onSelectDirectPatent: (drug: DrugResult, patentNumber: string) => void;
}

export function SearchPage({
  query,
  onQueryChange,
  onSubmitSearch,
  isLoading,
  error,
  searchResponse,
  fromCache,
  cachedAt,
  recentSearches,
  onRemoveCached,
  onSelectDrug,
  onSelectDirectPatent,
}: SearchPageProps) {
  const detectedType = useMemo(() => detectQueryType(query), [query]);
  const isPatentInput = detectedType !== 'drug';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!query.trim() || isLoading) return;
    onSubmitSearch(query.trim(), false);
  };

  const handleExampleClick = (example: string) => {
    onQueryChange(example);
    onSubmitSearch(example, false);
  };

  const dataAsOf = searchResponse?.matches?.[0]?.dataAsOf;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-10">
      {/* Hero / Search Console */}
      <section className="pt-4 sm:pt-8">
        <div className="max-w-3xl space-y-3">
          <h1
            className="text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl dark:text-slate-50"
            style={{ textWrap: 'balance' }}
          >
            Pharmaceutical Patent Landscape Intelligence
          </h1>
          <p className="text-base leading-relaxed text-slate-600 dark:text-slate-400">
            Enter a generic or brand drug name, or a US, EP, WO/PCT, or Indian
            patent number to examine global patent families, FDA Orange Book
            exclusivities, synthesis procedures, and verification links.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-7">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => onQueryChange(e.target.value)}
                placeholder='Search by drug name ("sitagliptin", "Januvia") or patent number ("US 7,326,708", "EP 1412357", "WO 2003/004498", "IN 209816")'
                aria-label="Search drug name or patent number"
                className={`h-13 w-full rounded-xl border border-slate-300 bg-white pl-12 pr-4 text-base text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-teal-400 ${
                  isPatentInput ? 'font-mono' : ''
                }`}
              />
            </div>
            <button
              type="submit"
              disabled={!query.trim() || isLoading}
              className="inline-flex h-13 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-teal-600 px-6 text-sm font-semibold text-white transition-colors hover:bg-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400 dark:focus-visible:ring-offset-slate-950"
            >
              <span>{isLoading ? 'Researching…' : 'Research Patents'}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Live auto-detection bar & example buttons */}
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Examples:
              </span>
              {EXAMPLE_QUERIES.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => handleExampleClick(item.label)}
                  disabled={isLoading}
                  className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:border-teal-500/60 hover:text-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-teal-500/60 dark:hover:text-teal-300"
                >
                  <span className={item.hint === 'US Patent' ? 'font-mono' : ''}>
                    {item.label}
                  </span>
                </button>
              ))}
            </div>

            {query.trim() && (
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>Auto-detected:</span>
                <span className="font-medium text-teal-700 dark:text-teal-400">
                  {getQueryTypeLabel(detectedType)}
                </span>
              </div>
            )}
          </div>
        </form>
      </section>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <p className="leading-relaxed">{error}</p>
          <button
            type="button"
            onClick={() => onSubmitSearch(query.trim(), true)}
            className="whitespace-nowrap rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200 dark:hover:bg-rose-900"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading State */}
      {isLoading && (
        <ResearchLoadingState stages={DRUG_RESEARCH_STAGES} variant="drug" />
      )}

      {/* Search Results */}
      {!isLoading && searchResponse && (
        <section className="space-y-5">
          {dataAsOf && <AiDataBanner dataAsOf={dataAsOf} />}

          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                Matching Drugs for &ldquo;{searchResponse.query}&rdquo;
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {searchResponse.matches.length}{' '}
                {searchResponse.matches.length === 1 ? 'match' : 'matches'} ·{' '}
                {getQueryTypeLabel(searchResponse.detectedType)}
                {cachedAt && (
                  <>
                    {' '}
                    · {fromCache ? 'Served from 7-day cache' : 'Fresh result'} (
                    {formatRelativeCacheAge(cachedAt)})
                  </>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSubmitSearch(searchResponse.query, true)}
              className="whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-teal-500/50 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-teal-500/50 dark:hover:text-teal-300"
            >
              Regenerate Search
            </button>
          </div>

          {searchResponse.matches.length === 0 ? (
            <div className="space-y-5">
              {/* Google-style "Did you mean" / "Are you looking for" prompt */}
              {searchResponse.didYouMean &&
                searchResponse.didYouMean.length > 0 && (
                  <div className="rounded-xl border border-teal-200 bg-white p-6 dark:border-teal-900/70 dark:bg-slate-900/90">
                    {searchResponse.didYouMean[0].kind === 'spelling' && (
                      <div className="mb-4 border-b border-slate-100 pb-4 text-base dark:border-slate-800">
                        <span className="text-slate-600 dark:text-slate-400">
                          Did you mean:{' '}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleExampleClick(
                              searchResponse.didYouMean![0].query
                            )
                          }
                          className="font-semibold italic text-teal-700 underline decoration-teal-500/60 underline-offset-4 transition-colors hover:text-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:text-teal-400 dark:hover:text-teal-300"
                        >
                          {searchResponse.didYouMean[0].label}
                        </button>
                        <span className="ml-2 text-xs text-slate-500 dark:text-slate-400">
                          ({searchResponse.didYouMean[0].reason})
                        </span>
                      </div>
                    )}

                    <div className="space-y-3">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          No exact match found for &ldquo;{searchResponse.query}
                          &rdquo;. Are you looking for one of these?
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          Select a verified drug name or patent number below to
                          run an accurate search.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                        {searchResponse.didYouMean.map((suggestion, idx) => (
                          <button
                            key={`${suggestion.query}-${idx}`}
                            type="button"
                            onClick={() => handleExampleClick(suggestion.query)}
                            className="group flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3 text-left transition-colors hover:border-teal-500 hover:bg-teal-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:border-slate-800 dark:bg-slate-950/60 dark:hover:border-teal-500/70 dark:hover:bg-teal-950/30"
                          >
                            <div className="min-w-0">
                              <p
                                className={`truncate text-sm font-semibold text-slate-900 group-hover:text-teal-700 dark:text-slate-100 dark:group-hover:text-teal-300 ${
                                  suggestion.kind === 'related-patent'
                                    ? 'font-mono'
                                    : ''
                                }`}
                              >
                                {suggestion.label}
                              </p>
                              <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                                {suggestion.reason}
                              </p>
                            </div>
                            <ArrowRight
                              className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-teal-600 dark:group-hover:text-teal-400"
                              aria-hidden="true"
                            />
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

              {(!searchResponse.didYouMean ||
                searchResponse.didYouMean.length === 0) && (
                <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
                  <FileSearch className="mx-auto h-8 w-8 text-slate-400" />
                  <h3 className="mt-3 text-base font-semibold text-slate-900 dark:text-slate-100">
                    No exact drug or patent match found for &ldquo;
                    {searchResponse.query}&rdquo;
                  </h3>
                  <p className="mx-auto mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
                    Check the spelling, search by generic INN name, or enter a
                    full patent number with country prefix (e.g. US 7,326,708,
                    EP 1412357, WO 2003/004498, IN 209816).
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {searchResponse.matches.map((drug, idx) => {
                const countries = getDistinctCountries(drug.patents);
                const latestExpiry = getLatestDate(
                  drug.patents.map((p) => p.expiryDate)
                );
                const matchedPatent = searchResponse.matchedPatentNumber;

                return (
                  <article
                    key={`${drug.genericName}-${idx}`}
                    className="rounded-xl border border-slate-200 bg-white p-6 transition-colors hover:border-teal-500/60 dark:border-slate-800 dark:bg-slate-900/90 dark:hover:border-teal-500/60"
                  >
                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                          <h3 className="text-xl font-bold capitalize text-slate-900 dark:text-slate-50">
                            {drug.genericName}
                          </h3>
                          {drug.brandNames.length > 0 && (
                            <span className="text-sm font-medium text-teal-700 dark:text-teal-400">
                              {drug.brandNames.join(', ')}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          <span>{drug.company || 'Company not known'}</span>
                          {drug.casNumber && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-slate-700 dark:text-slate-200">
                                CAS {drug.casNumber}
                              </span>
                            </>
                          )}
                          {drug.ndaNumbers.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-slate-600 dark:text-slate-300">
                                {drug.ndaNumbers.join(', ')}
                              </span>
                            </>
                          )}
                          {countries.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono">
                                {countries.join(' / ')}
                              </span>
                            </>
                          )}
                        </div>
                        {drug.synopsis && (
                          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                            {drug.synopsis}
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        {matchedPatent && (
                          <button
                            type="button"
                            onClick={() =>
                              onSelectDirectPatent(drug, matchedPatent)
                            }
                            className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-lg border border-teal-600/40 bg-teal-50 px-3.5 font-mono text-xs font-medium text-teal-800 transition-colors hover:bg-teal-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:border-teal-500/40 dark:bg-teal-950/50 dark:text-teal-300 dark:hover:bg-teal-900/60"
                          >
                            <span>Inspect {matchedPatent}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onSelectDrug(drug)}
                          className="inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white transition-colors hover:bg-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:bg-slate-100 dark:text-slate-950 dark:hover:bg-teal-400"
                        >
                          <span>Open Drug Portfolio</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-5 dark:border-slate-800">
                      <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Patents Found
                        </p>
                        <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                          {drug.patents.length}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Latest Patent Expiry
                        </p>
                        <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                          {latestExpiry || '—'}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          FDA Exclusivities
                        </p>
                        <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                          {drug.exclusivities.length}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Jurisdictions
                        </p>
                        <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                          {countries.length}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Est. AI Accuracy
                        </p>
                        <p className="mt-1 font-mono text-lg font-semibold tabular-nums text-teal-700 dark:text-teal-400">
                          {typeof drug.accuracyScore === 'number'
                            ? `~${drug.accuracyScore}%`
                            : '—'}
                        </p>
                      </div>
                    </div>
                  </article>
                );
              })}

              {/* Related searches row beneath exact matches */}
              {searchResponse.didYouMean &&
                searchResponse.didYouMean.length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900/80">
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                      Related drugs &amp; combinations
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-2">
                      {searchResponse.didYouMean.map((suggestion, idx) => (
                        <button
                          key={`${suggestion.query}-${idx}`}
                          type="button"
                          onClick={() => handleExampleClick(suggestion.query)}
                          title={suggestion.reason}
                          className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-700 transition-colors hover:border-teal-500/60 hover:text-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:border-teal-500/60 dark:hover:text-teal-300"
                        >
                          <span
                            className={
                              suggestion.kind === 'related-patent'
                                ? 'font-mono'
                                : ''
                            }
                          >
                            {suggestion.label}
                          </span>
                          <ArrowRight
                            className="h-3 w-3 text-slate-400"
                            aria-hidden="true"
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
            </div>
          )}
        </section>
      )}

      {/* Recent Cached Searches */}
      {!isLoading && recentSearches.length > 0 && (
        <section className="space-y-4 border-t border-slate-200 pt-8 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Recent Cached Searches
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Stored locally for 7 days
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {recentSearches.map((item) => (
              <div
                key={item.query}
                className="group flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-3 transition-colors hover:border-teal-500/60 dark:border-slate-800 dark:bg-slate-900/80 dark:hover:border-teal-500/60"
              >
                <button
                  type="button"
                  onClick={() => handleExampleClick(item.query)}
                  className="min-w-0 flex-1 text-left focus-visible:outline-none"
                >
                  <p
                    className={`truncate text-sm font-semibold text-slate-900 group-hover:text-teal-700 dark:text-slate-100 dark:group-hover:text-teal-300 ${
                      item.detectedType !== 'drug' ? 'font-mono' : 'capitalize'
                    }`}
                  >
                    {item.query}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-slate-500 dark:text-slate-400">
                    <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{formatRelativeCacheAge(item.cachedAt)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {item.totalPatents} patents
                    </span>
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveCached(item.query)}
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-slate-400 transition-colors hover:bg-slate-100 hover:text-rose-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:hover:bg-slate-800 dark:hover:text-rose-400"
                  aria-label={`Remove ${item.query} from cache`}
                  title="Remove from cache"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
