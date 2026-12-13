import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckSquare,
  Copy,
  Download,
  Info,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Square,
} from 'lucide-react';
import type { ChecklistDefinition } from '../services/VerificationStore';
import type { ConfidenceLevel, PatentStatus } from '../types/patent';
import {
  formatPatentStatus,
  formatRelativeCacheAge,
  getTodayISO,
  type TimelineItem,
} from '../utils/patentUtils';

export function AiDataBanner({ dataAsOf }: { dataAsOf: string }) {
  return (
    <div
      role="note"
      className="flex items-start gap-3 rounded-lg border border-teal-200/80 bg-teal-50/70 px-4 py-3 text-sm text-slate-700 dark:border-teal-900/70 dark:bg-teal-950/30 dark:text-slate-300"
    >
      <Info
        className="mt-0.5 h-4 w-4 shrink-0 text-teal-700 dark:text-teal-400"
        aria-hidden="true"
      />
      <p className="leading-relaxed">
        AI-generated from Gemini&apos;s training data (as of{' '}
        <span className="font-mono font-medium text-slate-900 dark:text-slate-100">
          {dataAsOf || 'unknown'}
        </span>
        ). It may be incomplete or out of date — verify each patent using the
        links provided.
      </p>
    </div>
  );
}

export function getAccuracyToneClasses(score: number): string {
  if (score >= 80) {
    return 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/50 dark:text-emerald-300';
  }
  if (score >= 55) {
    return 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/50 dark:text-amber-300';
  }
  return 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-300';
}

export function ConfidenceIndicator({
  level,
  accuracyScore,
}: {
  level: ConfidenceLevel | string;
  accuracyScore?: number | null;
}) {
  const normalized = (level || 'low').toLowerCase();
  const scoreText =
    typeof accuracyScore === 'number' && Number.isFinite(accuracyScore)
      ? `${Math.max(0, Math.min(95, Math.round(accuracyScore)))}%`
      : null;

  if (normalized === 'high') {
    return (
      <span
        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/50 dark:text-emerald-300"
        title={
          scoreText
            ? `High confidence · ~${scoreText} estimated accuracy`
            : 'High confidence'
        }
      >
        <span aria-hidden="true">●</span>
        <span>High</span>
        {scoreText && (
          <span className="font-mono tabular-nums opacity-85">
            · {scoreText}
          </span>
        )}
      </span>
    );
  }
  if (normalized === 'medium') {
    return (
      <span
        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/50 dark:text-amber-300"
        title={
          scoreText
            ? `Medium confidence · ~${scoreText} estimated accuracy`
            : 'Medium confidence'
        }
      >
        <span aria-hidden="true">▲</span>
        <span>Medium</span>
        {scoreText && (
          <span className="font-mono tabular-nums opacity-85">
            · {scoreText}
          </span>
        )}
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-xs font-medium text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-300"
      title={
        scoreText
          ? `Low confidence · ~${scoreText} estimated accuracy — verify independently`
          : 'Low confidence — verify independently'
      }
    >
      <span aria-hidden="true">▼</span>
      <span>Low</span>
      {scoreText && (
        <span className="font-mono tabular-nums opacity-85">· {scoreText}</span>
      )}
    </span>
  );
}

export function AccuracyRatingBar({
  score,
  rationale,
  verifiedCount,
  totalChecks,
  onOpenChecklist,
}: {
  score: number;
  rationale?: string | null;
  verifiedCount: number;
  totalChecks: number;
  onOpenChecklist?: () => void;
}) {
  const clamped = Math.max(0, Math.min(95, Math.round(score)));
  const allVerified = totalChecks > 0 && verifiedCount === totalChecks;
  const tone = getAccuracyToneClasses(clamped);

  return (
    <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4 sm:flex-row sm:items-center dark:border-slate-800 dark:bg-slate-950/50">
      <div className="min-w-0 space-y-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            Estimated AI Accuracy Rate
          </span>
          <span
            className={`inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-xs font-semibold tabular-nums ${tone}`}
          >
            ~{clamped}%
          </span>
          <span className="text-xs text-slate-400" aria-hidden="true">
            ·
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
            <ShieldCheck
              className={`h-3.5 w-3.5 ${
                allVerified
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-teal-600 dark:text-teal-400'
              }`}
              aria-hidden="true"
            />
            <span className="font-mono tabular-nums">
              {verifiedCount}/{totalChecks}
            </span>
            <span>
              {allVerified
                ? 'Primary-source checks completed'
                : 'Primary-source checks verified'}
            </span>
          </span>
        </div>
        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          {rationale ||
            'AI-derived patent data cannot be guaranteed 100% accurate without confirmation against live USPTO, EPO, WIPO, or InPASS records.'}
        </p>
      </div>

      {onOpenChecklist && (
        <button
          type="button"
          onClick={onOpenChecklist}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:border-teal-500/60 hover:text-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-teal-500/60 dark:hover:text-teal-300"
        >
          <span>Verification Checklist</span>
        </button>
      )}
    </div>
  );
}

export function VerificationChecklistPanel({
  title,
  subtitle,
  items,
  checkedMap,
  onToggle,
  onReset,
  verifyActionLabel,
  onVerifyAction,
}: {
  title: string;
  subtitle: string;
  items: ChecklistDefinition[];
  checkedMap: Record<string, boolean>;
  onToggle: (id: string) => void;
  onReset: () => void;
  verifyActionLabel?: string;
  onVerifyAction?: () => void;
}) {
  const completed = items.filter((item) => Boolean(checkedMap[item.id])).length;
  const pct = items.length > 0 ? Math.round((completed / items.length) * 100) : 0;

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/90">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4 dark:border-slate-800">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {title}
            </h3>
            <span className="font-mono text-xs font-medium tabular-nums text-teal-700 dark:text-teal-400">
              {completed} / {items.length} verified ({pct}%)
            </span>
          </div>
          <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {verifyActionLabel && onVerifyAction && (
            <button
              type="button"
              onClick={onVerifyAction}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-teal-600/40 bg-teal-50 px-3 text-xs font-medium text-teal-800 transition-colors hover:bg-teal-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:border-teal-500/40 dark:bg-teal-950/50 dark:text-teal-300 dark:hover:bg-teal-900/60"
            >
              <span>{verifyActionLabel}</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          {completed > 0 && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600 transition-colors hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Progress Track */}
      <div
        className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Primary source verification progress"
      >
        <div
          className="h-full rounded-full bg-teal-600 transition-all duration-200 dark:bg-teal-400"
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Interactive Checklist Rows */}
      <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800/80">
        {items.map((item) => {
          const isChecked = Boolean(checkedMap[item.id]);
          return (
            <li key={item.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={isChecked}
                onClick={() => onToggle(item.id)}
                className="flex min-h-[44px] w-full items-start gap-3 py-3 text-left transition-colors hover:bg-slate-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-500 dark:hover:bg-slate-800/40"
              >
                {isChecked ? (
                  <CheckSquare
                    className="mt-0.5 h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400"
                    aria-hidden="true"
                  />
                ) : (
                  <Square
                    className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500"
                    aria-hidden="true"
                  />
                )}
                <div className="min-w-0">
                  <p
                    className={`text-sm font-medium ${
                      isChecked
                        ? 'text-slate-500 line-through dark:text-slate-400'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {item.label}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {item.description}
                  </p>
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function StatusLabel({ status }: { status: PatentStatus | string }) {
  const label = formatPatentStatus(status);
  const colorMap: Record<string, string> = {
    'in-force': 'text-emerald-700 dark:text-emerald-400',
    expired: 'text-slate-500 dark:text-slate-400',
    pending: 'text-amber-700 dark:text-amber-400',
    revoked: 'text-rose-700 dark:text-rose-400',
    unknown: 'text-slate-500 dark:text-slate-400',
  };
  return (
    <span
      className={`whitespace-nowrap text-xs font-medium ${colorMap[status] ?? colorMap.unknown}`}
    >
      {label}
    </span>
  );
}

export function CopyableMono({
  value,
  className = '',
}: {
  value: string;
  className?: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard API may be restricted in some contexts
    }
  };

  return (
    <span className={`inline-flex items-center gap-1.5 ${className}`}>
      <span className="font-mono tabular-nums">{value}</span>
      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:hover:bg-slate-800 dark:hover:text-slate-200"
        title={copied ? 'Copied' : `Copy ${value}`}
        aria-label={`Copy ${value}`}
      >
        {copied ? (
          <Check className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
        ) : (
          <Copy className="h-3.5 w-3.5" />
        )}
      </button>
    </span>
  );
}

export function ActionToolbar({
  fromCache,
  cachedAt,
  isRefreshing,
  onRegenerate,
  onExportJSON,
  onExportCSV,
}: {
  fromCache: boolean;
  cachedAt: number | null;
  isRefreshing: boolean;
  onRegenerate: () => void;
  onExportJSON: () => void;
  onExportCSV: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {cachedAt && (
        <span className="mr-1 text-xs text-slate-500 dark:text-slate-400">
          {fromCache ? 'Cached' : 'Updated'} {formatRelativeCacheAge(cachedAt)}
        </span>
      )}
      <button
        type="button"
        onClick={onRegenerate}
        disabled={isRefreshing}
        className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:border-teal-500/50 hover:text-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-teal-500/60 dark:hover:text-teal-300"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
        <span>{isRefreshing ? 'Regenerating…' : 'Regenerate'}</span>
      </button>
      <button
        type="button"
        onClick={onExportJSON}
        className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800"
      >
        <Download className="h-3.5 w-3.5" />
        <span>Export JSON</span>
      </button>
      <button
        type="button"
        onClick={onExportCSV}
        className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600 dark:hover:bg-slate-800"
      >
        <Download className="h-3.5 w-3.5" />
        <span>Export CSV</span>
      </button>
    </div>
  );
}

export function ResearchLoadingState({
  stages,
  variant = 'drug',
}: {
  stages: string[];
  variant?: 'drug' | 'patent';
}) {
  const [stageIndex, setStageIndex] = useState(0);

  useEffect(() => {
    setStageIndex(0);
    const id = window.setInterval(() => {
      setStageIndex((prev) => (prev + 1 < stages.length ? prev + 1 : prev));
    }, 2400);
    return () => window.clearInterval(id);
  }, [stages]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-5 py-4 dark:border-slate-800 dark:bg-slate-900/90">
        <div className="flex items-center gap-3">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-teal-600 border-t-transparent dark:border-teal-400" />
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {stages[stageIndex]}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Querying structured pharmaceutical patent knowledge…
            </p>
          </div>
        </div>
        <span className="font-mono text-xs tabular-nums text-slate-400 dark:text-slate-500">
          {stageIndex + 1} / {stages.length}
        </span>
      </div>

      {variant === 'drug' ? (
        <div className="space-y-4">
          {[1, 2].map((item) => (
            <div
              key={item}
              className="animate-pulse rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/80"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-2.5">
                  <div className="h-6 w-48 rounded bg-slate-200 dark:bg-slate-800" />
                  <div className="h-4 w-72 rounded bg-slate-100 dark:bg-slate-800/70" />
                </div>
                <div className="h-9 w-32 rounded-lg bg-slate-100 dark:bg-slate-800" />
              </div>
              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[1, 2, 3, 4].map((cell) => (
                  <div
                    key={cell}
                    className="h-14 rounded-lg bg-slate-100 dark:bg-slate-800/60"
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {[1, 2].map((card) => (
              <div
                key={card}
                className="animate-pulse rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/80"
              >
                <div className="h-5 w-40 rounded bg-slate-200 dark:bg-slate-800" />
                <div className="mt-5 space-y-3">
                  {[1, 2, 3, 4, 5].map((row) => (
                    <div key={row} className="flex justify-between gap-4">
                      <div className="h-4 w-28 rounded bg-slate-100 dark:bg-slate-800/70" />
                      <div className="h-4 w-44 rounded bg-slate-200 dark:bg-slate-800" />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="animate-pulse rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900/80">
            <div className="h-5 w-52 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="mt-4 space-y-3">
              {[1, 2, 3].map((row) => (
                <div
                  key={row}
                  className="h-16 rounded-lg bg-slate-100 dark:bg-slate-800/60"
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function NotFoundNotice({ items }: { items: string[] }) {
  if (!items || items.length === 0) return null;
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-400">
      <div className="flex items-start gap-2.5">
        <AlertTriangle
          className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400"
          aria-hidden="true"
        />
        <div>
          <span className="font-medium text-slate-800 dark:text-slate-200">
            Fields omitted due to insufficient confidence:{' '}
          </span>
          <span className="font-mono">{items.join(', ')}</span>
        </div>
      </div>
    </div>
  );
}

export function VerticalTimeline({
  items,
  onSelectPatent,
}: {
  items: TimelineItem[];
  onSelectPatent?: (patentNumber: string) => void;
}) {
  const today = getTodayISO();

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        No dated milestones are available for this timeline.
      </div>
    );
  }

  let todayIndex = items.findIndex((item) => item.date > today);
  if (todayIndex === -1) {
    todayIndex = items.length;
  }

  const categoryColor: Record<TimelineItem['category'], string> = {
    priority: 'text-slate-600 dark:text-slate-300',
    filing: 'text-sky-700 dark:text-sky-400',
    publication: 'text-indigo-700 dark:text-indigo-400',
    grant: 'text-emerald-700 dark:text-emerald-400',
    approval: 'text-teal-700 dark:text-teal-400',
    exclusivity: 'text-amber-700 dark:text-amber-400',
    'nominal-expiry': 'text-slate-600 dark:text-slate-400',
    expiry: 'text-rose-700 dark:text-rose-400',
  };

  const renderTodayMarker = () => (
    <div key="today-marker" className="relative flex items-center py-4 pl-8 sm:pl-36">
      <div
        className="absolute left-2.5 top-0 h-1/2 w-px bg-slate-300 dark:bg-slate-700 sm:left-[7.75rem]"
        aria-hidden="true"
      />
      <div
        className="absolute bottom-0 left-2.5 h-1/2 w-px border-l border-dashed border-teal-500/70 dark:border-teal-400/70 sm:left-[7.75rem]"
        aria-hidden="true"
      />
      <div
        className="absolute left-1 h-3.5 w-3.5 rounded-full border-2 border-teal-600 bg-white dark:border-teal-400 dark:bg-slate-950 sm:left-[7.32rem]"
        aria-hidden="true"
      />
      <div className="flex w-full items-center gap-3">
        <span className="whitespace-nowrap rounded-md bg-teal-600 px-2.5 py-0.5 font-mono text-xs font-medium text-white dark:bg-teal-500 dark:text-slate-950">
          Today · {today}
        </span>
        <div className="h-px flex-1 border-t border-dashed border-teal-500/60 dark:border-teal-400/50" />
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
        <span>Chronological milestones from earliest priority through patent and regulatory expiries.</span>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-2">
            <span className="inline-block h-3 w-3 rounded-sm border border-slate-400 bg-white dark:border-slate-500 dark:bg-slate-900" />
            <span>Past / Historical (solid)</span>
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="inline-block h-3 w-3 rounded-sm border border-dashed border-teal-500 bg-teal-50/40 dark:border-teal-400 dark:bg-teal-950/30" />
            <span>Future (dashed)</span>
          </span>
        </div>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white px-4 py-5 sm:px-6 dark:border-slate-800 dark:bg-slate-900/90">
        {items.map((item, idx) => {
          const showTodayBefore = idx === todayIndex;
          const isLast = idx === items.length - 1;
          const clickable = Boolean(item.patentNumber && onSelectPatent);

          return (
            <div key={item.id}>
              {showTodayBefore && renderTodayMarker()}
              <div className="relative flex flex-col gap-1 pb-5 pl-8 sm:flex-row sm:items-start sm:gap-6 sm:pl-0">
                <div className="sm:w-28 sm:shrink-0 sm:pt-1 sm:text-right">
                  <span className="font-mono text-xs font-medium tabular-nums text-slate-600 dark:text-slate-300">
                    {item.date}
                  </span>
                </div>

                <div
                  className={`absolute left-2.5 top-2 bottom-0 w-px sm:left-[7.75rem] ${
                    isLast && todayIndex !== items.length
                      ? 'hidden'
                      : item.isFuture
                        ? 'border-l border-dashed border-teal-500/60 dark:border-teal-400/50'
                        : 'bg-slate-200 dark:bg-slate-700'
                  }`}
                  aria-hidden="true"
                />

                <div
                  className={`absolute left-[5px] top-1.5 h-2.5 w-2.5 rounded-full sm:left-[7.45rem] ${
                    item.isFuture
                      ? 'border border-dashed border-teal-600 bg-white dark:border-teal-400 dark:bg-slate-950'
                      : 'bg-slate-500 dark:bg-slate-400'
                  }`}
                  aria-hidden="true"
                />

                <div
                  className={`flex-1 rounded-lg px-4 py-3 sm:ml-6 ${
                    item.isFuture
                      ? 'border border-dashed border-teal-400/80 bg-teal-50/30 dark:border-teal-700/80 dark:bg-teal-950/20'
                      : 'border border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-950/40'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {clickable ? (
                        <button
                          type="button"
                          onClick={() => onSelectPatent?.(item.patentNumber!)}
                          className="text-left text-sm font-semibold text-slate-900 underline-offset-4 hover:text-teal-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:text-slate-100 dark:hover:text-teal-300"
                        >
                          {item.label}
                        </button>
                      ) : (
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {item.label}
                        </span>
                      )}
                    </div>
                    <span
                      className={`text-xs font-medium capitalize ${categoryColor[item.category]}`}
                    >
                      {item.isFuture ? 'Upcoming' : 'Historical'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {item.detail}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
        {todayIndex === items.length && renderTodayMarker()}
      </div>
    </div>
  );
}
