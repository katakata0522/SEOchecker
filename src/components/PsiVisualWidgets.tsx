import type { CheckSeverity } from '../shared/types';
import type { ThresholdMetricModel } from '../shared/reportVisuals';
import { TermTooltip } from './TermTooltip';

/**
 * PageSpeed Insights / Lighthouse-style dual Shape + Color status indicator:
 * - fail: Red Triangle (▲)
 * - warn: Amber Square (■)
 * - pass: Emerald Circle (●)
 * - info: Neutral Outlined Circle (○)
 */
export function PsiStatusShape({
  status,
  size = 12,
}: {
  status: CheckSeverity;
  size?: number;
}) {
  if (status === 'fail') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 12 12"
        className="shrink-0 text-red-600"
        aria-hidden="true"
      >
        <polygon points="6,1 11.4,10.5 0.6,10.5" fill="currentColor" />
      </svg>
    );
  }
  if (status === 'warn') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 12 12"
        className="shrink-0 text-amber-500"
        aria-hidden="true"
      >
        <rect x="1.5" y="1.5" width="9" height="9" rx="1.5" fill="currentColor" />
      </svg>
    );
  }
  if (status === 'pass') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 12 12"
        className="shrink-0 text-emerald-600"
        aria-hidden="true"
      >
        <circle cx="6" cy="6" r="4.8" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 12 12"
      className="shrink-0 text-slate-400"
      aria-hidden="true"
    >
      <circle cx="6" cy="6" r="4.3" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

/**
 * Clickable PageSpeed Insights-style circular ring gauge KPI card.
 * Displays factual counts (never an invented arbitrary 0-100 score) and jumps straight
 * to the corresponding report section on click.
 */
export function CircularGaugeKpi({
  label,
  primaryText,
  secondaryUnit,
  subLabel,
  ratio,
  tone,
  targetAnchor,
  unavailable = false,
}: {
  label: string;
  primaryText: string;
  secondaryUnit?: string;
  subLabel: string;
  ratio: number; // 0..1
  tone: 'emerald' | 'amber' | 'red' | 'blue' | 'slate';
  targetAnchor: string;
  unavailable?: boolean;
}) {
  const clamped = unavailable ? 0 : Math.max(0, Math.min(1, ratio));
  const r = 28;
  const circumference = 2 * Math.PI * r;
  // Ensure even 0/N shows a subtle visual sliver when failed, or clean empty ring when unavailable
  const dashOffset = circumference * (1 - clamped);

  const ringStroke =
    tone === 'emerald'
      ? '#059669'
      : tone === 'red'
        ? '#DC2626'
        : tone === 'amber'
          ? '#D97706'
          : tone === 'blue'
            ? '#1D4ED8'
            : '#94A3B8';

  const ringTrack =
    tone === 'emerald'
      ? '#ECFDF5'
      : tone === 'red'
        ? '#FEF2F2'
        : tone === 'amber'
          ? '#FFFBEB'
          : tone === 'blue'
            ? '#EFF6FF'
            : '#F1F5F9';

  const valueColor =
    tone === 'emerald'
      ? 'text-emerald-700'
      : tone === 'red'
        ? 'text-red-700'
        : tone === 'amber'
          ? 'text-amber-700'
          : tone === 'blue'
            ? 'text-[#1D4ED8]'
            : 'text-slate-500';

  const handleJump = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const targetId = targetAnchor.replace(/^#/, '');
    const targetEl = document.getElementById(targetId);
    if (targetEl) {
      e.preventDefault();
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <a
      href={targetAnchor}
      onClick={handleJump}
      className="group flex flex-col items-center rounded-xl px-3 py-3 text-center transition-colors hover:bg-slate-50/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
    >
      <div className="relative flex h-[74px] w-[74px] items-center justify-center">
        <svg
          width="74"
          height="74"
          viewBox="0 0 74 74"
          className="-rotate-90"
          aria-hidden="true"
        >
          <circle
            cx="37"
            cy="37"
            r={r}
            fill={ringTrack}
            stroke="#E2E8F0"
            strokeWidth="5.5"
          />
          {!unavailable && (
            <circle
              cx="37"
              cy="37"
              r={r}
              fill="none"
              stroke={ringStroke}
              strokeWidth="5.5"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-[stroke-dashoffset] duration-300"
            />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
          <span
            className={`font-bold tabular-nums ${
              unavailable ? 'font-sans text-[12px]' : primaryText.length >= 5 ? 'font-mono text-[13px]' : 'font-mono text-[17px]'
            } ${valueColor}`}
          >
            {primaryText}
          </span>
          {secondaryUnit && (
            <span className="mt-0.5 font-mono text-[10px] font-medium text-slate-400">
              {secondaryUnit}
            </span>
          )}
        </div>
      </div>

      <div className="mt-2.5 text-[13px] font-semibold text-slate-800 group-hover:text-[#1D4ED8] transition-colors">
        {label}
      </div>
      <div className="mt-0.5 text-[11.5px] print:text-[10.5px] leading-snug text-slate-500 text-balance">
        {subLabel}
      </div>
    </a>
  );
}

/**
 * PageSpeed Insights-style 3-zone (Red / Amber / Green) threshold range bar
 * with current-value pin and plain-language distance hint.
 */
export function ThresholdRangeBar({
  metric,
  compact = false,
}: {
  metric: ThresholdMetricModel;
  compact?: boolean;
}) {
  const valueTone =
    metric.status === 'fail'
      ? 'text-red-700'
      : metric.status === 'warn'
        ? 'text-amber-700'
        : 'text-emerald-700';

  const pinBorder =
    metric.status === 'fail'
      ? 'border-red-600'
      : metric.status === 'warn'
        ? 'border-amber-600'
        : 'border-emerald-600';

  // Clamp pin horizontally so the circle never clips past the left/right edges
  const pinLeft = Math.max(2, Math.min(98, metric.markerPct));

  return (
    <div className={compact ? 'space-y-1.5' : 'space-y-2'}>
      <div className="flex items-baseline justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 min-w-0 text-[12.5px] print:text-[11.5px] font-semibold leading-snug text-slate-800">
          <PsiStatusShape status={metric.status} size={10} />
          <span className="leading-snug">
            {metric.termId ? (
              <TermTooltip termId={metric.termId}>{metric.label}</TermTooltip>
            ) : (
              metric.label
            )}
          </span>
        </div>
        <div className={`shrink-0 font-mono text-[13px] font-bold tabular-nums ${valueTone}`}>
          {metric.value.toLocaleString('ja-JP')}
          <span className="ml-0.5 text-[11px] font-normal text-slate-500">{metric.unit}</span>
        </div>
      </div>

      {/* 3-Color Track + Current Position Pin */}
      <div className="relative pt-1 pb-1" aria-hidden="true">
        <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100">
          {metric.segments.map((seg, idx) => {
            const bg =
              seg.tone === 'red'
                ? 'bg-red-500/85'
                : seg.tone === 'amber'
                  ? 'bg-amber-400/90'
                  : 'bg-emerald-500/90';
            return (
              <div
                key={`${metric.id}-seg-${idx}`}
                className={`h-full ${bg} ${idx > 0 ? 'border-l border-white/80' : ''}`}
                style={{ width: `${seg.widthPct}%` }}
              />
            );
          })}
        </div>

        {/* Pin indicator */}
        <div
          className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 h-3.5 w-3.5 rounded-full border-2 bg-white shadow-xs ${pinBorder}`}
          style={{ left: `${pinLeft}%` }}
        />
      </div>

      {/* Numeric Axis Ticks */}
      <div className="relative h-3.5 font-mono text-[10px] tabular-nums text-slate-400" aria-hidden="true">
        {metric.axisTicks.map((tick, idx) => {
          const translateClass =
            idx === 0
              ? 'translate-x-0'
              : idx === metric.axisTicks.length - 1
                ? '-translate-x-full'
                : '-translate-x-1/2';
          return (
            <span
              key={`${metric.id}-tick-${tick.label}`}
              className={`absolute top-0 ${translateClass}`}
              style={{ left: `${tick.pct}%` }}
            >
              {tick.label}
            </span>
          );
        })}
      </div>

      <p className="text-[11.5px] leading-relaxed text-slate-600">{metric.distanceHint}</p>
    </div>
  );
}
