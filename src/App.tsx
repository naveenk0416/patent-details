import { useCallback, useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { DrugPage } from './components/DrugPage';
import { PatentPage } from './components/PatentPage';
import { SearchPage } from './components/SearchPage';
import { PatentResearchService } from './services/PatentResearchService';
import type {
  CachedSearchSummary,
  DrugResult,
  DrugSearchResponse,
  PatentDetail,
  PatentSummary,
} from './types/patent';

type ActiveScreen = 'search' | 'drug' | 'patent';

const THEME_STORAGE_KEY = 'dpr:theme';

function getInitialTheme(): 'light' | 'dark' {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
    ) {
      return 'dark';
    }
  } catch {
    // Ignore storage errors
  }
  return 'light';
}

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);
  const [screen, setScreen] = useState<ActiveScreen>('search');

  // Search state
  const [query, setQuery] = useState<string>('');
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResponse, setSearchResponse] =
    useState<DrugSearchResponse | null>(null);
  const [searchFromCache, setSearchFromCache] = useState<boolean>(false);
  const [searchCachedAt, setSearchCachedAt] = useState<number | null>(null);
  const [recentSearches, setRecentSearches] = useState<CachedSearchSummary[]>(
    () => PatentResearchService.getRecentDrugSearches()
  );

  // Selected Drug state
  const [selectedDrug, setSelectedDrug] = useState<DrugResult | null>(null);

  // Selected Patent state
  const [activePatentNumber, setActivePatentNumber] = useState<string>('');
  const [activePatentSummary, setActivePatentSummary] =
    useState<PatentSummary | null>(null);
  const [patentDetail, setPatentDetail] = useState<PatentDetail | null>(null);
  const [isLoadingPatent, setIsLoadingPatent] = useState<boolean>(false);
  const [patentError, setPatentError] = useState<string | null>(null);
  const [patentFromCache, setPatentFromCache] = useState<boolean>(false);
  const [patentCachedAt, setPatentCachedAt] = useState<number | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  const refreshRecentSearches = useCallback(() => {
    setRecentSearches(PatentResearchService.getRecentDrugSearches());
  }, []);

  const handleSearch = useCallback(
    async (searchTerm: string, forceRefresh = false) => {
      const cleaned = searchTerm.trim();
      if (!cleaned) return;

      setQuery(cleaned);
      setIsSearching(true);
      setSearchError(null);
      if (screen !== 'search') {
        setScreen('search');
      }

      try {
        const res = await PatentResearchService.researchDrug(cleaned, {
          forceRefresh,
        });
        setSearchResponse(res.data);
        setSearchFromCache(res.fromCache);
        setSearchCachedAt(res.cachedAt);
        refreshRecentSearches();
      } catch (err) {
        setSearchError(
          err instanceof Error
            ? err.message
            : 'Unable to complete drug patent search.'
        );
      } finally {
        setIsSearching(false);
      }
    },
    [refreshRecentSearches, screen]
  );

  const handleRegenerateDrug = useCallback(async () => {
    if (!selectedDrug) return;
    const lookupTerm = searchResponse?.query || selectedDrug.genericName;
    setIsSearching(true);
    setSearchError(null);
    try {
      const res = await PatentResearchService.researchDrug(lookupTerm, {
        forceRefresh: true,
      });
      setSearchResponse(res.data);
      setSearchFromCache(false);
      setSearchCachedAt(res.cachedAt);
      const updatedMatch =
        res.data.matches.find(
          (m) =>
            m.genericName.toLowerCase() ===
            selectedDrug.genericName.toLowerCase()
        ) ?? res.data.matches[0];
      if (updatedMatch) {
        setSelectedDrug(updatedMatch);
      }
      refreshRecentSearches();
    } catch (err) {
      setSearchError(
        err instanceof Error
          ? err.message
          : 'Unable to regenerate drug portfolio.'
      );
    } finally {
      setIsSearching(false);
    }
  }, [selectedDrug, searchResponse, refreshRecentSearches]);

  const loadPatentDetail = useCallback(
    async (
      patentNumber: string,
      summary: PatentSummary | null,
      drugContext: DrugResult | null,
      forceRefresh = false
    ) => {
      setActivePatentNumber(patentNumber);
      setActivePatentSummary(summary);
      setScreen('patent');
      setIsLoadingPatent(true);
      setPatentError(null);
      if (!forceRefresh) {
        setPatentDetail(null);
      }

      window.scrollTo({ top: 0, behavior: 'smooth' });

      try {
        const res = await PatentResearchService.researchPatent(
          patentNumber,
          {
            genericName: drugContext?.genericName,
            brandNames: drugContext?.brandNames,
            company: drugContext?.company,
            ndaNumbers: drugContext?.ndaNumbers,
            summary: summary ?? undefined,
          },
          { forceRefresh }
        );
        setPatentDetail(res.data);
        setPatentFromCache(res.fromCache);
        setPatentCachedAt(res.cachedAt);
      } catch (err) {
        setPatentError(
          err instanceof Error
            ? err.message
            : 'Unable to load detailed patent record.'
        );
      } finally {
        setIsLoadingPatent(false);
      }
    },
    []
  );

  const handleSelectDrug = useCallback((drug: DrugResult) => {
    setSelectedDrug(drug);
    setScreen('drug');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleSelectPatent = useCallback(
    (patent: PatentSummary) => {
      loadPatentDetail(patent.number, patent, selectedDrug, false);
    },
    [loadPatentDetail, selectedDrug]
  );

  const handleSelectDirectPatent = useCallback(
    (drug: DrugResult, patentNumber: string) => {
      setSelectedDrug(drug);
      const found =
        drug.patents.find(
          (p) =>
            p.number.replace(/[\s,]/g, '').toLowerCase() ===
            patentNumber.replace(/[\s,]/g, '').toLowerCase()
        ) ?? null;
      loadPatentDetail(found?.number ?? patentNumber, found, drug, false);
    },
    [loadPatentDetail]
  );

  const handleInspectFamilyPatent = useCallback(
    (memberNumber: string, country: string) => {
      const existingSummary =
        selectedDrug?.patents.find(
          (p) => p.number.toLowerCase() === memberNumber.toLowerCase()
        ) ?? {
          number: memberNumber,
          country,
          type: 'other' as const,
          title: null,
          filingDate: null,
          priorityDate: null,
          grantDate: null,
          expiryDate: null,
          status: 'unknown' as const,
          confidence: 'medium' as const,
        };
      loadPatentDetail(memberNumber, existingSummary, selectedDrug, false);
    },
    [loadPatentDetail, selectedDrug]
  );

  const handleRemoveCached = useCallback(
    (cachedQuery: string) => {
      PatentResearchService.removeCachedDrug(cachedQuery);
      refreshRecentSearches();
    },
    [refreshRecentSearches]
  );

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 dark:bg-[#0B0F17] dark:text-slate-100">
      {/* Top Bar (3-zone contract) */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-[#0B0F17]/95">
        <div className="mx-auto flex h-15 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => setScreen('search')}
            className="whitespace-nowrap shrink-0 font-['Plus_Jakarta_Sans'] text-base font-bold tracking-tight text-slate-900 transition-colors hover:text-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:text-slate-50 dark:hover:text-teal-400"
          >
            Drug Patent Research
          </button>

          {/* Zone 2: Clean Single-Line Nav Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-6 text-sm font-medium md:flex"
          >
            <button
              type="button"
              onClick={() => setScreen('search')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                screen === 'search'
                  ? 'text-teal-700 dark:text-teal-400'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
            >
              Search
            </button>
            {selectedDrug && (
              <button
                type="button"
                onClick={() => setScreen('drug')}
                className={`max-w-[180px] truncate whitespace-nowrap shrink-0 capitalize transition-colors ${
                  screen === 'drug'
                    ? 'text-teal-700 dark:text-teal-400'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {selectedDrug.genericName}
              </button>
            )}
            {activePatentNumber && (
              <button
                type="button"
                onClick={() => setScreen('patent')}
                className={`max-w-[180px] truncate whitespace-nowrap shrink-0 font-mono text-xs transition-colors ${
                  screen === 'patent'
                    ? 'text-teal-700 dark:text-teal-400'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {activePatentNumber}
              </button>
            )}
          </nav>

          {/* Zone 3: Single Primary Action (Light / Dark Mode Toggle) */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() =>
                setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))
              }
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
              className="inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:border-teal-500/50 hover:text-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-teal-500/50 dark:hover:text-teal-300"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Light Mode</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Dark Mode</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-4 py-8 sm:px-6">
        {screen === 'search' && (
          <SearchPage
            query={query}
            onQueryChange={setQuery}
            onSubmitSearch={handleSearch}
            isLoading={isSearching}
            error={searchError}
            searchResponse={searchResponse}
            fromCache={searchFromCache}
            cachedAt={searchCachedAt}
            recentSearches={recentSearches}
            onRemoveCached={handleRemoveCached}
            onSelectDrug={handleSelectDrug}
            onSelectDirectPatent={handleSelectDirectPatent}
          />
        )}

        {screen === 'drug' && selectedDrug && (
          <DrugPage
            drug={selectedDrug}
            fromCache={searchFromCache}
            cachedAt={searchCachedAt}
            isRefreshing={isSearching}
            onBackToSearch={() => setScreen('search')}
            onRegenerate={handleRegenerateDrug}
            onSelectPatent={handleSelectPatent}
          />
        )}

        {screen === 'patent' && activePatentNumber && (
          <PatentPage
            patentNumber={activePatentNumber}
            summary={activePatentSummary}
            parentDrug={selectedDrug}
            detail={patentDetail}
            isLoading={isLoadingPatent}
            error={patentError}
            fromCache={patentFromCache}
            cachedAt={patentCachedAt}
            onBackToDrug={() => setScreen('drug')}
            onBackToSearch={() => setScreen('search')}
            onRegenerate={() =>
              loadPatentDetail(
                activePatentNumber,
                activePatentSummary,
                selectedDrug,
                true
              )
            }
            onInspectFamilyPatent={handleInspectFamilyPatent}
          />
        )}
      </main>

      {/* Mandatory Legal Disclaimer Footer */}
      <footer className="mt-auto border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0B0F17]">
        <div className="mx-auto max-w-6xl px-4 py-5 text-xs leading-relaxed text-slate-500 sm:px-6 dark:text-slate-400">
          For research only — not legal advice. Patent expiry and
          freedom-to-operate need review by a registered patent attorney.
        </div>
      </footer>
    </div>
  );
}
