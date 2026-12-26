import { ExternalLink, ShieldAlert, Scale, Camera } from 'lucide-react';
import {
  HABITAT_META,
  IUCN_META,
  MONTH_LABELS,
  TAXON_META,
} from '../../data/constants';
import type {
  Citation,
  HabitatType,
  IUCNStatus,
  TaxonGroup,
  VerifiedPhoto,
} from '../../types/biodiversity';

export function IucnBadge({
  status,
  compact = false,
}: {
  status: IUCNStatus;
  compact?: boolean;
}) {
  const meta = IUCN_META[status];
  return (
    <span
      className="inline-flex items-center rounded px-2 py-0.5 text-xs font-semibold tracking-wide"
      style={{ backgroundColor: meta.bg, color: meta.text }}
      title={`IUCN Red List: ${meta.en}`}
    >
      {compact ? status : `IUCN ${meta.zh}`}
    </span>
  );
}

export function TaxonBadge({ taxon }: { taxon: TaxonGroup }) {
  const meta = TAXON_META[taxon];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${meta.badgeBg} ${meta.badgeText}`}
    >
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{ backgroundColor: meta.color }}
      />
      {meta.zh}
    </span>
  );
}

export function HabitatBadge({ habitat }: { habitat: HabitatType }) {
  const meta = HABITAT_META[habitat];
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-muted)] px-2 py-0.5 text-xs text-[var(--text-secondary)]">
      <span
        className="h-2 w-2 rounded-full shrink-0"
        style={{ backgroundColor: meta.markerColor }}
      />
      {meta.zh}
    </span>
  );
}

export function LegalBadge({ labels }: { labels: string[] }) {
  const hasCap170 = labels.some((l) => l.includes('第170章'));
  const hasCap586 = labels.some((l) => l.includes('第586章'));
  if (!hasCap170 && !hasCap586) return null;

  return (
    <span className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-[var(--accent-amber-soft)] px-2 py-0.5 text-xs font-medium text-[var(--accent-amber)]">
      <Scale className="h-3 w-3 shrink-0" />
      {[hasCap170 ? '第170章保護' : null, hasCap586 ? '第586章CITES' : null]
        .filter(Boolean)
        .join(' · ')}
    </span>
  );
}

export function SensitivityNotice() {
  return (
    <div className="flex items-start gap-2.5 rounded-lg border border-red-500/35 bg-[var(--danger-soft)] p-3 text-xs leading-relaxed text-[var(--danger)]">
      <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
      <div>
        <p className="font-semibold">高保育敏感度物種 — 座標保護聲明</p>
        <p className="mt-0.5 opacity-90">
          此物種屬受威脅或具盜獵／干擾風險物種。本系統僅列示宏觀生態區，絕不提供精確棲點或繁殖巢位；iNaturalist 公開點位亦已自動模糊化。野外偶遇請保持距離，切勿公開精確 GPS 位置。
        </p>
      </div>
    </div>
  );
}

export function VerifiedPhotoBox({
  photo,
  alt,
  aspectClass = 'aspect-[4/3]',
  showFullCredit = false,
}: {
  photo: VerifiedPhoto;
  alt: string;
  aspectClass?: string;
  showFullCredit?: boolean;
}) {
  return (
    <figure className="overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)]">
      <div className={`relative w-full overflow-hidden ${aspectClass}`}>
        <img
          src={photo.url}
          alt={alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          onError={(e) => {
            const target = e.currentTarget;
            target.style.display = 'none';
            const fallback = target.nextElementSibling as HTMLElement | null;
            if (fallback) fallback.style.display = 'flex';
          }}
        />
        <div
          style={{ display: 'none' }}
          className="h-full w-full flex-col items-center justify-center gap-1 p-4 text-center text-xs text-[var(--text-muted)]"
        >
          <Camera className="h-6 w-6 opacity-50" />
          <span>外部實拍相片暫時未能載入</span>
          <a
            href={photo.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="underline text-[var(--accent-primary)]"
          >
            前往原出處查閱
          </a>
        </div>
        {!showFullCredit && (
          <span className="absolute bottom-1.5 right-1.5 rounded bg-black/65 px-1.5 py-0.5 text-[10px] text-white backdrop-blur-xs">
            {photo.license}
          </span>
        )}
      </div>
      {showFullCredit && (
        <figcaption className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[11px] text-[var(--text-muted)]">
          <span className="truncate" title={photo.attribution}>
            實拍出處：{photo.attribution}（{photo.license}）
          </span>
          <a
            href={photo.sourceUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-medium text-[var(--accent-primary)] hover:underline shrink-0"
          >
            來源頁 <ExternalLink className="h-3 w-3" />
          </a>
        </figcaption>
      )}
    </figure>
  );
}

export function SeasonMiniStrip({
  activeMonths,
}: {
  activeMonths: number[];
}) {
  return (
    <div
      className="grid grid-cols-12 gap-0.5"
      title={`主要活躍月份：${activeMonths.map((m) => `${m}月`).join('、')}`}
    >
      {MONTH_LABELS.map((label, idx) => {
        const monthNum = idx + 1;
        const active = activeMonths.includes(monthNum);
        return (
          <div key={label} className="flex flex-col items-center gap-0.5">
            <div
              className={`h-1.5 w-full rounded-xs ${
                active
                  ? 'bg-[var(--accent-primary)]'
                  : 'bg-[var(--border-subtle)] opacity-55'
              }`}
            />
          </div>
        );
      })}
    </div>
  );
}

export function CitationList({ citations }: { citations: Citation[] }) {
  return (
    <ul className="space-y-2">
      {citations.map((c, idx) => (
        <li
          key={`${c.url}-${idx}`}
          className="flex items-start justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
        >
          <div className="min-w-0">
            <p className="font-medium text-[var(--text-primary)]">{c.title}</p>
            <p className="text-[var(--text-muted)]">{c.publisher}</p>
          </div>
          <a
            href={c.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--accent-primary)] hover:bg-[var(--accent-soft)] shrink-0"
          >
            查證 <ExternalLink className="h-3 w-3" />
          </a>
        </li>
      ))}
    </ul>
  );
}
