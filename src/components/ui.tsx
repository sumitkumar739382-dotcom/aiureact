import React, { useState } from 'react';
import {
  ArrowLeft,
  BookmarkCheck,
  BookOpen,
  Download,
  ImageOff,
  LayoutGrid,
  Music,
  Palette,
  Sparkles,
  Star,
  Theater,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { safeMediaUrl } from '../utils/helpers';

export type BannerTone =
  | 'violet'
  | 'rani'
  | 'teal'
  | 'maroon'
  | 'plum'
  | 'indigo'
  | 'saffron'
  | 'marigold'
  | 'ganga';

const CATEGORY_BANNER_SLUGS = [
  'music',
  'dance',
  'theatre',
  'literary',
  'fine-arts',
  'miscellaneous',
] as const;

export function PageBanner({
  title,
  subtitle = '',
  kicker = '',
  image = '/images/img_bhu_hero_banner.webp',
  tone = 'violet',
  categoryTone,
  showBack = false,
  backFallback = '/',
  actions = null,
}: {
  title: string;
  subtitle?: string;
  kicker?: string;
  image?: string;
  tone?: BannerTone;
  categoryTone?: string;
  showBack?: boolean;
  backFallback?: string;
  actions?: React.ReactNode;
}) {
  const { goBack, s } = useApp();
  const safeImg = safeMediaUrl(image) || '/images/img_bhu_hero_banner.webp';
  return (
    <header className={`page-banner page-banner-${tone}`}>
      <img
        src={safeImg}
        alt=""
        className="page-banner-bg"
        width={1200}
        height={480}
        loading="eager"
        decoding="async"
        aria-hidden="true"
        referrerPolicy="no-referrer"
      />
      <div className="page-banner-scrim" aria-hidden="true" />
      {categoryTone !== undefined
        ? CATEGORY_BANNER_SLUGS.map((slug) => (
            <div
              key={slug}
              className={`page-banner-scrim-layer page-banner-cat-${slug}${categoryTone === slug ? ' active' : ''}`}
              aria-hidden="true"
            />
          ))
        : null}
      <div className="page-banner-inner">
        <div className="page-banner-main">
          {showBack ? (
            <button
              type="button"
              className="page-banner-back"
              aria-label={s.back_cd}
              onClick={() => goBack(backFallback)}
            >
              <ArrowLeft size={20} aria-hidden="true" />
            </button>
          ) : null}
          <div className="page-banner-copy">
            {kicker ? <span className="page-banner-kicker">{kicker}</span> : null}
            <h1 className="page-banner-title">{title}</h1>
            {subtitle ? <p className="page-banner-sub">{subtitle}</p> : null}
          </div>
        </div>
        {actions ? <div className="page-banner-actions">{actions}</div> : null}
      </div>
    </header>
  );
}

export function CategoryIcon({ category, size = 14 }: { category: string; size?: number }) {
  switch (category.trim().toLowerCase()) {
    case 'all':
      return <LayoutGrid size={size} aria-hidden="true" />;
    case 'dance':
      return <Sparkles size={size} aria-hidden="true" />;
    case 'theatre':
      return <Theater size={size} aria-hidden="true" />;
    case 'literary':
      return <BookOpen size={size} aria-hidden="true" />;
    case 'fine arts':
      return <Palette size={size} aria-hidden="true" />;
    case 'miscellaneous':
      return <Star size={size} aria-hidden="true" />;
    case 'saved':
      return <BookmarkCheck size={size} aria-hidden="true" />;
    default:
      return <Music size={size} aria-hidden="true" />;
  }
}

export function CategoryBadge({ category, label }: { category: string; label?: string }) {
  const cat = category || 'Music';
  return (
    <span className="pill pill-secondary">
      <CategoryIcon category={cat} size={13} />
      {label || cat}
    </span>
  );
}

export function LiveStatusBadge({ status }: { status: string }) {
  const lower = (status || 'Open').toLowerCase();
  let cls = 'pill pill-secondary';
  if (lower === 'open') cls = 'pill pill-status-open';
  else if (lower === 'in progress') cls = 'pill pill-status-progress';
  else if (lower === 'crowded') cls = 'pill pill-status-crowded';
  else if (lower === 'closed') cls = 'pill pill-status-closed';

  return (
    <span className={cls}>
      <span className="status-dot" aria-hidden="true" />
      {status || 'Open'}
    </span>
  );
}

export function PageTopBar({
  title,
  showBack = true,
  backFallback = '/',
}: {
  title: string;
  showBack?: boolean;
  backFallback?: string;
}) {
  const { goBack, s } = useApp();
  if (!showBack) {
    return (
      <div className="section-header">
        <h1 className="section-header-title">{title}</h1>
      </div>
    );
  }
  return (
    <header className="top-app-bar">
      <div className="top-bar-left">
        <button
          type="button"
          className="icon-btn"
          aria-label={s.back_cd}
          onClick={() => goBack(backFallback)}
        >
          <ArrowLeft size={20} aria-hidden="true" />
        </button>
        <h1 className="top-bar-title">{title}</h1>
      </div>
    </header>
  );
}

export function SectionHeader({
  title,
  subtitle,
  count,
  icon,
}: {
  title: string;
  subtitle?: string;
  count?: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="section-header">
      <div className="stack-xs">
        <h2 className="section-header-title">
          {icon ? <span className="section-header-icon">{icon}</span> : null}
          <span>{title}</span>
        </h2>
        {subtitle ? <div className="text-xs muted-text">{subtitle}</div> : null}
      </div>
      {count ? <span className="pill pill-primary">{count}</span> : null}
    </div>
  );
}

export function InfoLine({
  label,
  value,
}: {
  label: string;
  value: string | number | null | undefined;
}) {
  const text = value == null || String(value).trim() === '' ? '—' : String(value);
  return (
    <div className="info-line">
      <span className="info-line-label">{label}</span>
      <span className="info-line-value">{text}</span>
    </div>
  );
}

export function ResilientImg({
  src,
  alt,
  className = '',
  width,
  height,
  loading = 'lazy',
  fallbackText,
}: {
  src: string;
  alt: string;
  className?: string;
  width?: number;
  height?: number;
  loading?: 'lazy' | 'eager';
  fallbackText?: string;
}) {
  const { s } = useApp();
  const [failed, setFailed] = useState(false);
  const safeSrc = safeMediaUrl(src);

  if (!safeSrc || failed) {
    return (
      <div className="media-fallback" role="img" aria-label={alt || fallbackText || s.image_unavailable}>
        <ImageOff size={20} aria-hidden="true" />
        <span>{fallbackText || s.image_unavailable}</span>
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt}
      className={className}
      width={width}
      height={height}
      loading={loading}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
}

export function Modal({
  open,
  title,
  onClose,
  wide = false,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  wide?: boolean;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={wide ? 'modal-panel modal-panel-wide' : 'modal-panel'}>
        <div className="row-between">
          <h2 className="m-0 font-display text-lg">{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function LightboxModal({
  item,
  onClose,
}: {
  item: { badge?: string; imgSrc: string; title: string; caption?: string } | null;
  onClose: () => void;
}) {
  if (!item) return null;
  return (
    <Modal open={Boolean(item)} title={item.title} onClose={onClose} wide>
      {item.imgSrc ? (
        <img
          src={item.imgSrc}
          alt={item.title}
          className="lightbox-img"
          loading="lazy"
          decoding="async"
        />
      ) : null}
      {item.badge ? <span className="pill pill-saffron-solid">{item.badge}</span> : null}
      {item.caption ? <p className="m-0 text-sm muted-text prose-measure">{item.caption}</p> : null}
    </Modal>
  );
}

export function InstallCard({ compact = false }: { compact?: boolean }) {
  const { isStandalone, canPromptInstall, isIos, triggerInstallPrompt, s } = useApp();
  if (isStandalone) return null;
  const subText = canPromptInstall
    ? s.install_card_sub
    : isIos
      ? s.ios_install_hint
      : s.install_card_sub;
  return (
    <div className={compact ? 'utility-block install-strip-standalone stack-xs' : 'utility-block stack-xs'}>
      <div className="install-card-row">
        <img
          src="/images/launcher_emblem.jpg"
          alt={s.app_name}
          className="install-card-logo"
          width={48}
          height={48}
          loading="lazy"
          decoding="async"
        />
        <div className="stack-xs flex-1">
          <h2 className="utility-heading">{s.install_card_title}</h2>
          <p className="m-0 text-sm muted-text">{subText}</p>
        </div>
      </div>
      <div className="mt-sm">
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => triggerInstallPrompt()}
        >
          <Download size={15} aria-hidden="true" />
          {s.install_app}
        </button>
      </div>
    </div>
  );
}

export function InstallGuideModal() {
  const { installGuideOpen, setInstallGuideOpen, s } = useApp();
  return (
    <Modal
      open={installGuideOpen}
      title={s.install_guide_title}
      onClose={() => setInstallGuideOpen(false)}
    >
      <div className="stack-sm text-sm muted-text">
        <div>
          <strong className="text-primary">Android (Chrome): </strong>
          {s.install_guide_android}
        </div>
        <div>
          <strong className="text-primary">iPhone / iPad (Safari): </strong>
          {s.install_guide_ios}
        </div>
        <div>
          <strong className="text-primary">Desktop (Chrome / Edge): </strong>
          {s.install_guide_desktop}
        </div>
        <div>
          <strong className="text-primary">In-app Browser: </strong>
          {s.install_guide_inapp}
        </div>
      </div>
      <div className="confirm-actions">
        <button type="button" className="btn btn-primary" onClick={() => setInstallGuideOpen(false)}>
          OK
        </button>
      </div>
    </Modal>
  );
}
