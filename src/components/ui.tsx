import React, { useEffect } from 'react';
import {
  Building2,
  ChevronLeft,
  Compass,
  Landmark,
  Music2,
  Theater,
  Trophy,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';

export function PageTopBar({ title, showBack = true }: { title: string; showBack?: boolean }) {
  const { navigate, s } = useApp();
  return (
    <div className="flex items-center gap-2 min-h-[44px]">
      {showBack && (
        <button
          type="button"
          onClick={() => (window.history.length > 1 ? window.history.back() : navigate('/'))}
          aria-label={s.back_cd}
          className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full text-bhu-ink hover:bg-bhu-sand transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
      )}
      <h1 className="font-display text-3xl sm:text-4xl font-bold text-bhu-maroon tracking-tight m-0 text-balance">
        {title}
      </h1>
    </div>
  );
}

export function SectionHeader({
  title,
  trailing,
}: {
  title: string;
  trailing?: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="font-display text-2xl font-bold text-bhu-ink m-0 text-balance">
        {title}
      </h2>
      {trailing && (
        <span className="text-sm font-semibold text-bhu-ink-muted tabular-nums whitespace-nowrap shrink-0">
          {trailing}
        </span>
      )}
    </div>
  );
}

export function InfoLine({ label, value }: { label: string; value?: string | null }) {
  if (!value) return null;
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs font-bold text-bhu-maroon">{label}</dt>
      <dd className="m-0 text-sm sm:text-base text-bhu-ink leading-relaxed">{value}</dd>
    </div>
  );
}

export function Breadcrumb({ items }: { items: { label: string; href?: string }[] }) {
  const { navigate, s } = useApp();
  return (
    <nav aria-label={s.breadcrumb_label} className="m-0">
      <ol className="flex flex-wrap items-center gap-1.5 list-none m-0 p-0 text-sm text-bhu-ink-muted">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <li key={`${item.label}-${idx}`} className="inline-flex items-center gap-1.5">
              {isLast || !item.href ? (
                <span aria-current={isLast ? 'page' : undefined} className="font-bold text-bhu-ink">
                  {item.label}
                </span>
              ) : (
                <a
                  href={item.href}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(item.href!);
                  }}
                  className="inline-flex items-center min-h-[44px] px-1 text-bhu-maroon font-semibold underline underline-offset-4 hover:text-bhu-maroon-dark"
                >
                  {item.label}
                </a>
              )}
              {!isLast && (
                <span aria-hidden="true" className="text-bhu-ink-muted font-bold">
                  ›
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function LiveStatusLabel({ status }: { status?: string }) {
  const clean = String(status || '').trim();
  if (!clean) return null;
  const low = clean.toLowerCase();
  let cls = 'text-status-success';
  if (low.includes('progress') || low.includes('busy')) cls = 'text-status-warning';
  else if (low.includes('crowd') || low.includes('full')) cls = 'text-status-crowded';
  else if (low.includes('clos')) cls = 'text-status-error';
  return <span className={`text-xs font-bold whitespace-nowrap ${cls}`}>{clean}</span>;
}

export function Modal({
  open,
  onClose,
  title,
  wide = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0f0809]/72"
    >
      <div
        className={`w-full ${wide ? 'max-w-3xl' : 'max-w-xl'} max-h-[90vh] overflow-y-auto bg-bhu-ivory text-bhu-ink border-[1.5px] border-bhu-gold rounded p-5 sm:p-6 shadow-2xl flex flex-col gap-4`}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold text-bhu-ink m-0">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-full text-bhu-ink hover:bg-bhu-sand transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/**
 * Editorial typographic & architectural artwork for venues, hostels, and gallery slots
 * when binary photography files are absent from the workspace.
 */
export function EditorialArtwork({
  variant = 'campus',
  eyebrow,
  title,
  aspect = 'aspect-video',
  className = '',
}: {
  variant?: 'music' | 'dance' | 'theatre' | 'campus' | 'finale' | 'hostel';
  eyebrow?: string;
  title: string;
  aspect?: string;
  className?: string;
}) {
  const bgClass =
    variant === 'music'
      ? 'artwork-music'
      : variant === 'dance'
        ? 'artwork-dance'
        : variant === 'theatre'
          ? 'artwork-theatre'
          : variant === 'finale'
            ? 'artwork-finale'
            : 'artwork-campus';

  const Icon =
    variant === 'music'
      ? Music2
      : variant === 'dance'
        ? Compass
        : variant === 'theatre'
          ? Theater
          : variant === 'finale'
            ? Trophy
            : variant === 'hostel'
              ? Building2
              : Landmark;

  return (
    <div
      className={`relative w-full ${aspect} ${bgClass} overflow-hidden rounded border border-bhu-sand-border flex flex-col justify-between p-4 sm:p-5 text-bhu-ivory ${className}`}
    >
      <svg
        viewBox="0 0 400 180"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="absolute inset-0 w-full h-full opacity-15 pointer-events-none"
      >
        <path
          d="M0 155 L0 120 L22 120 L22 96 L46 72 L70 96 L70 125 L100 125 L100 84 L126 52 L152 84 L152 120 L185 120 L185 104 L212 104 L212 68 L236 42 L260 68 L260 120 L292 120 L292 94 L322 70 L352 94 L352 122 L380 122 L380 100 L400 100 L400 155 Z"
          fill="#fbf4dc"
        />
        <rect x="0" y="155" width="400" height="25" fill="#d7b46b" opacity="0.5" />
      </svg>

      <div className="relative flex items-center justify-between gap-2">
        <span className="inline-flex items-center justify-center w-9 h-9 rounded border border-bhu-gold/50 bg-black/20 text-bhu-gold">
          <Icon className="w-4 h-4" />
        </span>
        {eyebrow && (
          <span className="text-xs font-semibold tracking-wide text-bhu-sand">
            {eyebrow}
          </span>
        )}
      </div>

      <div className="relative">
        <p className="font-display text-lg sm:text-xl font-bold leading-snug text-bhu-ivory m-0 line-clamp-2">
          {title}
        </p>
      </div>
    </div>
  );
}

export function GhatsSkylineSvg({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 1200 110"
      preserveAspectRatio="xMinYMax slice"
      aria-hidden="true"
      className={`w-full h-auto block text-bhu-maroon/20 ${className}`}
    >
      <path
        d="M0 95 L0 68 L30 68 L30 50 L48 34 L66 50 L66 72 L95 72 L95 44 L118 20 L141 44 L141 72 L180 72 L180 58 L205 58 L205 32 L228 12 L251 32 L251 64 L290 64 L290 74 L320 74 L320 52 L348 30 L376 52 L376 74 L420 74 L420 40 L442 18 L464 40 L464 74 L510 74 L510 60 L535 60 L535 38 L558 18 L581 38 L581 66 L620 66 L620 74 L660 74 L660 48 L684 26 L708 48 L708 74 L750 74 L750 56 L776 34 L802 56 L802 74 L845 74 L845 36 L868 14 L891 36 L891 74 L935 74 L935 58 L960 58 L960 42 L982 22 L1004 42 L1004 72 L1045 72 L1045 50 L1072 28 L1099 50 L1099 72 L1145 72 L1145 54 L1172 34 L1200 54 L1200 95 Z"
        fill="currentColor"
      />
      <rect x="0" y="95" width="1200" height="4" fill="#d7b46b" opacity="0.65" />
      <rect x="0" y="102" width="1200" height="2" fill="#233a7e" opacity="0.3" />
    </svg>
  );
}

export function FestivalHeroBanner() {
  const { prefs, s } = useApp();
  const altText =
    prefs.lang === 'hi'
      ? 'काशी युवा महोत्सव 2027 — भारतीय विश्वविद्यालय संघ (AIU) का 40वाँ अंतर-विश्वविद्यालय उत्तर मध्य क्षेत्र युवा महोत्सव, काशी हिन्दू विश्वविद्यालय, वाराणसी, 6–10 जनवरी 2027'
      : "Kashi Yuva Mahotsav 2027 — AIU's 40th Inter-University North Central Zone Youth Festival 2026-27 (UNIFEST), hosted by Banaras Hindu University, Varanasi, 6–10 January 2027";

  return (
    <div className="w-full bg-[#fffaf0] border-b border-bhu-gold overflow-hidden">
      <h1 className="sr-only">{s.welcome_title}</h1>
      <picture className="block w-full">
        <source
          media="(min-width: 768px)"
          srcSet="/assets/aistudio/desktop_f9cb57b1.jpg"
        />
        <img
          src="/assets/aistudio/mobile_d495e1e4.jpg"
          alt={altText}
          className="block w-full h-auto max-w-[1440px] mx-auto"
          fetchPriority="high"
        />
      </picture>
    </div>
  );
}
