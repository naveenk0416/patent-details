import type {
  CacheRecord,
  CachedSearchSummary,
  DrugSearchResponse,
  PatentDetail,
  PatentSummary,
} from '../types/patent';
import { detectQueryType } from '../utils/patentUtils';

const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const DRUG_CACHE_PREFIX = 'dpr:v4:drug:';
const PATENT_CACHE_PREFIX = 'dpr:v3:patent:';
const API_BASE_URL = 'https://patent-details.onrender.com';

function normalizeKey(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

function readCache<T>(storageKey: string): CacheRecord<T> | null {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheRecord<T>;
    if (!parsed || typeof parsed.expiresAt !== 'number' || Date.now() > parsed.expiresAt) {
      localStorage.removeItem(storageKey);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeCache<T>(storageKey: string, data: T): CacheRecord<T> {
  const now = Date.now();
  const record: CacheRecord<T> = {
    key: storageKey,
    data,
    cachedAt: now,
    expiresAt: now + CACHE_TTL_MS,
  };
  try {
    localStorage.setItem(storageKey, JSON.stringify(record));
  } catch {
    // Ignore storage quota errors cleanly
  }
  return record;
}

export interface ResearchResult<T> {
  data: T;
  fromCache: boolean;
  cachedAt: number;
}

export interface PatentContext {
  genericName?: string;
  brandNames?: string[];
  company?: string | null;
  ndaNumbers?: string[];
  summary?: Partial<PatentSummary>;
}

/**
 * Single client service wrapping the two Gemini research endpoints
 * (drug-level portfolio research and patent-level deep dive) with 7-day localStorage caching.
 */
class PatentResearchServiceImpl {
  async researchDrug(
    query: string,
    options: { forceRefresh?: boolean; signal?: AbortSignal } = {}
  ): Promise<ResearchResult<DrugSearchResponse>> {
    const trimmed = query.trim();
    const detectedType = detectQueryType(trimmed);
    const cacheKey = `${DRUG_CACHE_PREFIX}${normalizeKey(trimmed)}`;

    if (!options.forceRefresh) {
      const cached = readCache<DrugSearchResponse>(cacheKey);
      if (cached) {
        return {
          data: cached.data,
          fromCache: true,
          cachedAt: cached.cachedAt,
        };
      }
    }

    const response = await fetch(`${API_BASE_URL}/api/research/drug`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: trimmed, detectedType }),
      signal: options.signal,
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(
        typeof payload?.error === 'string'
          ? payload.error
          : `Drug patent search failed (HTTP ${response.status}).`
      );
    }

    const result = payload as DrugSearchResponse;
    const saved = writeCache(cacheKey, result);
    return {
      data: result,
      fromCache: false,
      cachedAt: saved.cachedAt,
    };
  }

  async researchPatent(
    patentNumber: string,
    context?: PatentContext,
    options: { forceRefresh?: boolean; signal?: AbortSignal } = {}
  ): Promise<ResearchResult<PatentDetail>> {
    const trimmed = patentNumber.trim();
    const cacheKey = `${PATENT_CACHE_PREFIX}${normalizeKey(trimmed)}`;

    if (!options.forceRefresh) {
      const cached = readCache<PatentDetail>(cacheKey);
      if (cached) {
        return {
          data: cached.data,
          fromCache: true,
          cachedAt: cached.cachedAt,
        };
      }
    }

    const response = await fetch(`${API_BASE_URL}/api/research/patent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ patentNumber: trimmed, context }),
      signal: options.signal,
    });

    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(
        typeof payload?.error === 'string'
          ? payload.error
          : `Patent detail lookup failed (HTTP ${response.status}).`
      );
    }

    const detail = payload as PatentDetail;
    const saved = writeCache(cacheKey, detail);
    return {
      data: detail,
      fromCache: false,
      cachedAt: saved.cachedAt,
    };
  }

  getRecentDrugSearches(): CachedSearchSummary[] {
    const results: CachedSearchSummary[] = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith(DRUG_CACHE_PREFIX)) continue;
        const record = readCache<DrugSearchResponse>(key);
        if (!record || !record.data?.matches?.length) continue;
        const first = record.data.matches[0];
        const totalPatents = record.data.matches.reduce(
          (sum, m) => sum + (m.patents?.length ?? 0),
          0
        );
        results.push({
          query: record.data.query,
          detectedType: record.data.detectedType,
          cachedAt: record.cachedAt,
          matchCount: record.data.matches.length,
          primaryGenericName: first.genericName,
          totalPatents,
        });
      }
    } catch {
      return [];
    }
    return results.sort((a, b) => b.cachedAt - a.cachedAt).slice(0, 8);
  }

  removeCachedDrug(query: string): void {
    try {
      localStorage.removeItem(`${DRUG_CACHE_PREFIX}${normalizeKey(query)}`);
    } catch {
      // Ignore storage errors
    }
  }
}

export const PatentResearchService = new PatentResearchServiceImpl();
