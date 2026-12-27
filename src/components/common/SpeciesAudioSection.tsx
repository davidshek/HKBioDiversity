import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  KeyRound,
  Loader2,
  MapPin,
  Volume2,
} from 'lucide-react';
import {
  clearXenoCantoApiKey,
  fetchAnimalSoundsForSpecies,
  getXenoCantoSpeciesExploreUrl,
  isVocalSpeciesTaxon,
  loadXenoCantoApiKey,
  saveXenoCantoApiKey,
  type DualSoundFetchResult,
} from '../../services/soundRecordings';
import type {
  AnimalSoundRecording,
  BioKingdom,
  TaxonGroup,
} from '../../types/biodiversity';

interface SpeciesAudioSectionProps {
  scientificName: string;
  zhName: string;
  inatTaxonId?: number | null;
  taxonomy: {
    kingdom?: BioKingdom;
    className?: string;
    order?: string;
    family?: string;
    taxonGroup?: TaxonGroup;
  };
  compact?: boolean;
}

function AudioRecordingCard({
  rec,
  playbackRate,
  compact,
}: {
  rec: AnimalSoundRecording;
  playbackRate: number;
  compact?: boolean;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  return (
    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
        <div className="flex flex-wrap items-center gap-1">
          <span
            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
              rec.source === 'xeno-canto'
                ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                : 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
            }`}
          >
            {rec.source === 'xeno-canto' ? 'Xeno-canto' : 'iNaturalist'}
          </span>
          {rec.isHongKong && (
            <span className="inline-flex items-center gap-0.5 rounded bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--accent-primary)]">
              <MapPin className="h-2.5 w-2.5" /> 香港錄音
            </span>
          )}
          {rec.quality && (
            <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 font-mono-sci text-[10px] font-semibold text-[var(--text-secondary)]">
              品質 {rec.quality}
            </span>
          )}
          {rec.callType && (
            <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
              {rec.callType}
            </span>
          )}
          {rec.length && (
            <span className="font-mono-sci text-[10px] text-[var(--text-muted)]">
              {rec.length}
            </span>
          )}
        </div>
        <a
          href={rec.pageUrl}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[var(--accent-primary)] hover:underline shrink-0"
        >
          原頁 <ExternalLink className="h-2.5 w-2.5" />
        </a>
      </div>

      {/* Xeno-canto Sonogram */}
      {rec.sonogramUrl && !compact && (
        <div className="overflow-hidden rounded-md border border-[var(--border-subtle)] bg-slate-900">
          <img
            src={rec.sonogramUrl}
            alt={`${rec.id} 聲譜圖 Sonogram`}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="h-20 w-full object-cover"
          />
        </div>
      )}

      {/* Native HTML5 Streaming Audio Player (preload="none" preserves mobile data) */}
      <audio
        ref={audioRef}
        controls
        preload="none"
        src={rec.audioUrl}
        onPlay={() => {
          if (audioRef.current) {
            audioRef.current.playbackRate = playbackRate;
          }
        }}
        className="h-9 w-full"
      />

      <p className="text-[10px] leading-relaxed text-[var(--text-muted)]">
        地點：{rec.location} · 日期：{rec.date} · 錄音：{rec.recordist}（
        {rec.license}）
      </p>
    </div>
  );
}

export function SpeciesAudioSection({
  scientificName,
  zhName,
  inatTaxonId,
  taxonomy,
  compact = false,
}: SpeciesAudioSectionProps) {
  const isVocal = isVocalSpeciesTaxon(taxonomy);
  const [xcApiKey, setXcApiKey] = useState<string>(() => loadXenoCantoApiKey());
  const [showKeySetup, setShowKeySetup] = useState(false);
  const [keyDraft, setKeyDraft] = useState<string>(() => loadXenoCantoApiKey());
  const [playbackRate, setPlaybackRate] = useState<0.5 | 1>(1);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<DualSoundFetchResult | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    if (!isVocal || !scientificName) {
      setResult(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    fetchAnimalSoundsForSpecies({
      scientificName,
      inatTaxonId,
      xcApiKey,
      maxPerSource: compact ? 2 : 4,
    })
      .then((res) => {
        if (!cancelled) setResult(res);
      })
      .catch(() => {
        if (!cancelled) {
          setResult({
            recordings: [],
            xcStatus: xcApiKey ? 'error' : 'no_key',
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isVocal, scientificName, inatTaxonId, xcApiKey, compact, reloadTick]);

  if (!isVocal || !scientificName) return null;

  const xcExploreUrl = getXenoCantoSpeciesExploreUrl(scientificName);
  const recordings = result?.recordings ?? [];
  const hkCount = recordings.filter((r) => r.isHongKong).length;

  function handleSaveKey(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = keyDraft.trim();
    saveXenoCantoApiKey(trimmed);
    setXcApiKey(trimmed);
    setShowKeySetup(false);
    setReloadTick((t) => t + 1);
  }

  function handleClearKey() {
    clearXenoCantoApiKey();
    setKeyDraft('');
    setXcApiKey('');
    setShowKeySetup(false);
    setReloadTick((t) => t + 1);
  }

  return (
    <section
      aria-label={`${zhName} 動物叫聲與聲譜`}
      className="rounded-xl border border-amber-500/30 bg-[var(--bg-surface)] p-3.5 shadow-xs space-y-3"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="flex items-center gap-1.5 font-serif-editorial text-sm font-bold text-[var(--text-primary)]">
            <Volume2 className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            {compact ? `${zhName} 叫聲試聽` : '動物叫聲與聲譜（Xeno-canto ＋ iNaturalist）'}
          </h3>
          {!compact && (
            <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
              雙源即時串流（免 Key 載入 iNaturalist 錄音，填寫個人免費 Key 即同步載入 Xeno-canto 高質錄音與聲譜圖）
              {hkCount > 0 ? ` · 含 ${hkCount} 筆香港實錄` : ''}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {/* 0.5x / 1x Playback Speed Toggle (great for bats & high-frequency katydids) */}
          <div
            role="group"
            aria-label="播放速度切換"
            className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-0.5 text-[10px] font-semibold"
          >
            <button
              type="button"
              onClick={() => setPlaybackRate(1)}
              aria-pressed={playbackRate === 1}
              className={`rounded px-1.5 py-0.5 transition-colors ${
                playbackRate === 1
                  ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              1×
            </button>
            <button
              type="button"
              onClick={() => setPlaybackRate(0.5)}
              aria-pressed={playbackRate === 0.5}
              title="0.5 倍慢速播放（適合聆聽蝙蝠、高頻螽斯或急促鳥鳴）"
              className={`rounded px-1.5 py-0.5 transition-colors ${
                playbackRate === 0.5
                  ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              0.5×
            </button>
          </div>

          {!compact && (
            <button
              type="button"
              onClick={() => setShowKeySetup((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors ${
                xcApiKey
                  ? 'border-amber-500/40 bg-amber-500/12 text-amber-800 dark:text-amber-300'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
              }`}
            >
              <KeyRound className="h-3 w-3" />
              {xcApiKey ? 'XC Key 已設定' : '設定 XC 免費 Key'}
            </button>
          )}

          <a
            href={xcExploreUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[11px] font-medium text-[var(--accent-primary)] hover:bg-[var(--accent-soft)]"
          >
            Xeno-canto <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      {/* Inline LocalStorage Xeno-canto API v3 Key Setup Drawer */}
      {showKeySetup && (
        <form
          onSubmit={handleSaveKey}
          className="rounded-lg border border-amber-500/35 bg-[var(--bg-elevated)] p-3 space-y-2 text-xs"
        >
          <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
            Xeno-canto API v3 需要個人免費 Key（可免費註冊後於{' '}
            <a
              href="https://xeno-canto.org/account"
              target="_blank"
              rel="noreferrer"
              className="font-semibold text-[var(--accent-primary)] underline"
            >
              xeno-canto.org/account
            </a>{' '}
            取得）。此 Key <strong>只儲存於你目前裝置瀏覽器本機（localStorage）</strong>，絕不上傳伺服器。
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              type="password"
              value={keyDraft}
              onChange={(e) => setKeyDraft(e.target.value)}
              placeholder="貼上你嘅 Xeno-canto API v3 Key…"
              aria-label="Xeno-canto API v3 Key"
              className="min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono-sci text-xs text-[var(--text-primary)]"
            />
            <button
              type="submit"
              className="rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[var(--accent-primary-hover)] dark:text-[#0c1210]"
            >
              儲存並載入
            </button>
            {xcApiKey && (
              <button
                type="button"
                onClick={handleClearKey}
                className="rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs text-red-600 hover:bg-red-500/10 dark:text-red-400"
              >
                清除
              </button>
            )}
          </div>
        </form>
      )}

      {/* Ethical Field Observation Warning */}
      {!compact && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-2 text-[11px] leading-relaxed text-amber-900 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            <strong>野外觀察倫理守則：</strong>
            請僅作辨識學習用途，<strong>切勿</strong>於繁殖季節或對受威脅物種在野外使用錄音回播（Playback）引誘或干擾野生動物。
          </span>
        </div>
      )}

      {/* Xeno-canto Error Notice (if invalid key) */}
      {result?.xcStatus === 'error' && result.xcError && (
        <p className="rounded-lg bg-[var(--danger-soft)] px-2.5 py-1.5 text-[11px] text-[var(--danger)]">
          Xeno-canto 查詢提示：{result.xcError}（仍正常顯示 iNaturalist 錄音）
        </p>
      )}

      {/* Loading / Recordings Grid / Empty Fallback */}
      {loading ? (
        <div className="flex items-center gap-2 py-3 text-xs text-[var(--text-muted)]">
          <Loader2 className="h-4 w-4 animate-spin text-amber-500" />
          正在載入實錄動物叫聲…
        </div>
      ) : recordings.length > 0 ? (
        <div
          className={`grid grid-cols-1 gap-2.5 ${
            compact ? '' : 'md:grid-cols-2'
          }`}
        >
          {recordings.map((rec) => (
            <AudioRecordingCard
              key={rec.id}
              rec={rec}
              playbackRate={playbackRate}
              compact={compact}
            />
          ))}
        </div>
      ) : (
        <p className="text-xs text-[var(--text-muted)]">
          暫未於 iNaturalist 找到此種公開錄音。
          {!xcApiKey
            ? '可按上方「設定 XC 免費 Key」啟用 Xeno-canto 站內串流，或直接點「Xeno-canto ↗」前往原站聆聽。'
            : '可按「Xeno-canto ↗」前往原站查看更多地區錄音。'}
        </p>
      )}
    </section>
  );
}
