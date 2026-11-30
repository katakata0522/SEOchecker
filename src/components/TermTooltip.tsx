import {
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { getGlossaryEntry, tokenizeTextWithGlossary } from '../shared/glossary';

interface TermTooltipProps {
  termId: string;
  children?: ReactNode;
  className?: string;
}

interface FloatingPosition {
  top: number;
  left: number;
  placement: 'top' | 'bottom';
  arrowLeft: number;
}

const TOOLTIP_MAX_WIDTH = 312;
const VIEWPORT_PADDING = 12;
const VERTICAL_OFFSET = 10;

export function TermTooltip({ termId, children, className = '' }: TermTooltipProps) {
  const entry = getGlossaryEntry(termId);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<FloatingPosition | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const tooltipRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const pointerDownRef = useRef(false);
  const openedByHoverRef = useRef(false);
  const hoveredAtRef = useRef(0);
  const tooltipId = useId();

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const scheduleClose = useCallback(() => {
    clearCloseTimer();
    closeTimerRef.current = window.setTimeout(() => {
      openedByHoverRef.current = false;
      setOpen(false);
    }, 120);
  }, [clearCloseTimer]);

  const handleMouseEnter = useCallback(() => {
    clearCloseTimer();
    openedByHoverRef.current = true;
    hoveredAtRef.current = Date.now();
    setOpen(true);
  }, [clearCloseTimer]);

  const handleFocus = useCallback(() => {
    // Ignore pointer-triggered focus so click/tap toggle never collides with focus open
    if (pointerDownRef.current) return;
    clearCloseTimer();
    openedByHoverRef.current = false;
    setOpen(true);
  }, [clearCloseTimer]);

  const handleBlur = useCallback(() => {
    scheduleClose();
  }, [scheduleClose]);

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    if (!triggerEl) return;

    const rect = triggerEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const tooltipWidth = Math.min(TOOLTIP_MAX_WIDTH, vw - VIEWPORT_PADDING * 2);
    const measuredHeight = tooltipRef.current?.offsetHeight ?? 156;

    const triggerCenterX = rect.left + rect.width / 2;
    const clampedLeft = Math.max(
      VIEWPORT_PADDING,
      Math.min(triggerCenterX - tooltipWidth / 2, vw - tooltipWidth - VIEWPORT_PADDING)
    );

    const spaceAbove = rect.top;
    const spaceBelow = vh - rect.bottom;
    const preferTop =
      spaceAbove >= measuredHeight + VERTICAL_OFFSET + VIEWPORT_PADDING ||
      (spaceAbove > spaceBelow && spaceBelow < measuredHeight + VERTICAL_OFFSET);

    const placement: 'top' | 'bottom' = preferTop ? 'top' : 'bottom';
    const rawTop =
      placement === 'top'
        ? rect.top - measuredHeight - VERTICAL_OFFSET
        : rect.bottom + VERTICAL_OFFSET;
    const clampedTop = Math.max(
      VIEWPORT_PADDING,
      Math.min(rawTop, vh - measuredHeight - VIEWPORT_PADDING)
    );

    const arrowLeft = Math.max(
      18,
      Math.min(triggerCenterX - clampedLeft, tooltipWidth - 18)
    );

    setPosition({
      top: clampedTop,
      left: clampedLeft,
      placement,
      arrowLeft,
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const raf = window.requestAnimationFrame(updatePosition);
    return () => window.cancelAnimationFrame(raf);
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        clearCloseTimer();
        openedByHoverRef.current = false;
        setOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        !triggerRef.current?.contains(target) &&
        !tooltipRef.current?.contains(target)
      ) {
        clearCloseTimer();
        openedByHoverRef.current = false;
        setOpen(false);
      }
    };
    const onViewportChange = () => updatePosition();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('touchstart', onPointerDown, { passive: true });
    window.addEventListener('scroll', onViewportChange, true);
    window.addEventListener('resize', onViewportChange);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('touchstart', onPointerDown);
      window.removeEventListener('scroll', onViewportChange, true);
      window.removeEventListener('resize', onViewportChange);
    };
  }, [open, updatePosition, clearCloseTimer]);

  useEffect(() => {
    return () => clearCloseTimer();
  }, [clearCloseTimer]);

  if (!entry) {
    return <>{children}</>;
  }

  const categoryColor =
    entry.category === 'crawler'
      ? 'text-[#1D4ED8]'
      : entry.category === 'seo'
        ? 'text-emerald-700'
        : 'text-slate-600';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-describedby={open ? tooltipId : undefined}
        aria-expanded={open}
        data-glossary-term={entry.id}
        onPointerDown={() => {
          pointerDownRef.current = true;
        }}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={scheduleClose}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onClick={(e) => {
          e.stopPropagation();
          clearCloseTimer();
          pointerDownRef.current = false;
          const justHovered = Date.now() - hoveredAtRef.current < 300;
          setOpen((prev) => {
            if (prev && (openedByHoverRef.current || justHovered)) {
              // Keep open when tapping on touch devices or clicking a hovered term
              openedByHoverRef.current = false;
              return true;
            }
            openedByHoverRef.current = false;
            return !prev;
          });
        }}
        className={`inline cursor-help rounded-xs border-b border-dotted border-slate-400/90 text-left font-inherit text-inherit transition-colors hover:border-[#1D4ED8] hover:text-[#1D4ED8] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]/40 focus-visible:ring-offset-1 ${className}`}
      >
        {children ?? entry.term}
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={tooltipRef}
            id={tooltipId}
            role="tooltip"
            onMouseEnter={clearCloseTimer}
            onMouseLeave={scheduleClose}
            style={{
              position: 'fixed',
              top: position ? `${position.top}px` : '-9999px',
              left: position ? `${position.left}px` : '-9999px',
              width: `min(${TOOLTIP_MAX_WIDTH}px, calc(100vw - ${VIEWPORT_PADDING * 2}px))`,
              visibility: position ? 'visible' : 'hidden',
            }}
            className="print-hidden z-50 rounded-xl border border-slate-200 bg-white p-4 text-left text-slate-800 shadow-[0_14px_34px_-10px_rgba(15,23,42,0.2)]"
          >
            {position && (
              <span
                aria-hidden="true"
                style={{ left: `${position.arrowLeft}px` }}
                className={`pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-slate-200 bg-white ${
                  position.placement === 'top'
                    ? '-bottom-[5.5px] border-r border-b'
                    : '-top-[5.5px] border-t border-l'
                }`}
              />
            )}

            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                  <span className="font-mono text-[13px] font-bold text-slate-900">
                    {entry.term}
                  </span>
                  <span className={`text-[11px] font-semibold shrink-0 ${categoryColor}`}>
                    {entry.categoryLabel}
                  </span>
                </div>
                <div className="mt-0.5 text-[11.5px] font-semibold text-slate-500">
                  {entry.reading}
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  clearCloseTimer();
                  openedByHoverRef.current = false;
                  setOpen(false);
                }}
                aria-label={`${entry.term}の解説を閉じる`}
                className="-mr-1 -mt-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-2 text-[12.5px] leading-[1.7] text-slate-700">
              {entry.summary}
            </p>

            <div className="mt-2.5 border-t border-slate-100 pt-2 text-[12px] leading-[1.65] text-slate-600">
              <span className="font-semibold text-slate-800">ポイント：</span>
              {entry.whyItMatters}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

interface RichGlossaryTextProps {
  text: string;
}

export function RichGlossaryText({ text }: RichGlossaryTextProps) {
  const segments = tokenizeTextWithGlossary(text);
  return (
    <>
      {segments.map((seg, idx) =>
        seg.type === 'term' && seg.termId ? (
          <TermTooltip key={`${seg.termId}-${idx}`} termId={seg.termId}>
            {seg.text}
          </TermTooltip>
        ) : (
          <span key={idx}>{seg.text}</span>
        )
      )}
    </>
  );
}
