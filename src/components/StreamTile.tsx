import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  ExternalLink,
  Eye,
  EyeOff,
  Headphones,
  Maximize2,
  Minimize2,
  Pencil,
  RefreshCw,
  Repeat,
  RotateCcw,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  Link2,
  Check,
  X,
} from 'lucide-react';
import { StreamTile as StreamTileType } from '../types';
import { playbackTypeLabel, withMutedParam } from '../lib/parser';

interface StreamTileProps {
  tile: StreamTileType;
  slotIndex: number;
  isFocused: boolean;
  isSolo: boolean;
  effectiveMuted: boolean;
  effectiveBlurred: boolean;
  localObjectUrl?: string;
  isDragging: boolean;
  isDragOver: boolean;
  isAnyDragging: boolean;
  onDragStart: (e: React.DragEvent<HTMLDivElement>, tileId: string) => void;
  onDragEnd: () => void;
  onDragOver: (e: React.DragEvent<HTMLDivElement>, tileId: string) => void;
  onDragLeave: (tileId: string) => void;
  onDrop: (e: React.DragEvent<HTMLDivElement>, tileId: string) => void;
  onToggleFocus: (tileId: string) => void;
  onToggleMute: (tileId: string) => void;
  onToggleSolo: (tileId: string) => void;
  onToggleBlur: (tileId: string) => void;
  onUpdateTile: (tileId: string, patch: Partial<StreamTileType>) => void;
  onQuickSwapUrl: (tileId: string, rawUrl: string) => void;
  onEdit: (tile: StreamTileType) => void;
  onRemove: (tileId: string) => void;
  onAttachLocalFile: (tileId: string, file: File) => void;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2];

export const StreamTile: React.FC<StreamTileProps> = ({
  tile,
  slotIndex,
  isFocused,
  isSolo,
  effectiveMuted,
  effectiveBlurred,
  localObjectUrl,
  isDragging,
  isDragOver,
  isAnyDragging,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDragLeave,
  onDrop,
  onToggleFocus,
  onToggleMute,
  onToggleSolo,
  onToggleBlur,
  onUpdateTile,
  onQuickSwapUrl,
  onEdit,
  onRemove,
  onAttachLocalFile,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [isPeeked, setIsPeeked] = useState(false);
  const [showQuickSwap, setShowQuickSwap] = useState(false);
  const [quickSwapValue, setQuickSwapValue] = useState('');
  const [iframeLoaded, setIframeLoaded] = useState(false);

  const isHtml5 =
    tile.playbackType === 'hls' ||
    tile.playbackType === 'video' ||
    tile.playbackType === 'local';

  const mediaSrc = tile.playbackType === 'local' ? localObjectUrl : tile.playerUrl;
  const shouldBlur = effectiveBlurred && !isPeeked;

  // Keep HTML5 video mute/speed/loop synced in real time without reloading
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = effectiveMuted;
    video.loop = tile.loop;
    video.playbackRate = tile.playbackRate;
  }, [effectiveMuted, tile.loop, tile.playbackRate, reloadNonce, mediaSrc]);

  // Attach HLS.js or direct video source
  useEffect(() => {
    setMediaError(null);
    if (!isHtml5) return;
    const video = videoRef.current;
    if (!video) return;

    if (!mediaSrc) {
      if (tile.playbackType === 'local') {
        setMediaError('Local file needs re-selection after page reload.');
      }
      return;
    }

    let hls: Hls | null = null;
    const isHlsSource =
      tile.playbackType === 'hls' || /\.m3u8(\?|$)/i.test(mediaSrc);

    if (isHlsSource) {
      if (Hls.isSupported()) {
        hls = new Hls({
          enableWorker: true,
          lowLatencyMode: true,
          backBufferLength: 30,
        });
        hls.loadSource(mediaSrc);
        hls.attachMedia(video);
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          video.play().catch(() => {
            // Autoplay may wait for user interaction if unmuted
          });
        });
        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (data.fatal) {
            if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
              setMediaError(
                'Stream unavailable, expired, or blocked by CORS headers.'
              );
            } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
              hls?.recoverMediaError();
            } else {
              setMediaError('Playback error on this HLS stream.');
            }
          }
        });
      } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
        video.src = mediaSrc;
        video.play().catch(() => {});
      } else {
        setMediaError('HLS playback is not supported in this browser.');
      }
    } else {
      video.src = mediaSrc;
      video.load();
      video.play().catch(() => {});
    }

    return () => {
      if (hls) {
        hls.destroy();
      }
    };
  }, [isHtml5, mediaSrc, tile.playbackType, reloadNonce]);

  // Reset iframe state on URL change or manual reload
  useEffect(() => {
    setIframeLoaded(false);
  }, [tile.playerUrl, reloadNonce]);

  const handleCycleSpeed = () => {
    const idx = SPEED_OPTIONS.indexOf(tile.playbackRate);
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    onUpdateTile(tile.id, { playbackRate: next });
  };

  const handleQuickSwapSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickSwapValue.trim()) return;
    onQuickSwapUrl(tile.id, quickSwapValue.trim());
    setQuickSwapValue('');
    setShowQuickSwap(false);
    setReloadNonce((n) => n + 1);
  };

  const iframeSrc = !isHtml5 ? withMutedParam(tile, effectiveMuted) : '';
  const slotNumber = String(slotIndex + 1).padStart(2, '0');
  const canOpenOriginal = /^https?:\/\//i.test(tile.originalUrl);

  return (
    <div
      draggable
      onDragStart={(e) => onDragStart(e, tile.id)}
      onDragEnd={onDragEnd}
      onDragOver={(e) => onDragOver(e, tile.id)}
      onDragLeave={() => onDragLeave(tile.id)}
      onDrop={(e) => onDrop(e, tile.id)}
      onMouseEnter={() => {
        if (effectiveBlurred) setIsPeeked(true);
      }}
      onMouseLeave={() => setIsPeeked(false)}
      className={[
        'group relative w-full h-full overflow-hidden rounded-lg bg-[#13171D] border transition-[border-color,opacity,transform] duration-150',
        isSolo
          ? 'border-[#E87D2F]'
          : isFocused
            ? 'border-[#E87D2F]/80'
            : 'border-[#242B36] hover:border-[#334155]',
        isDragging ? 'opacity-45 scale-[0.985]' : 'opacity-100',
        isDragOver ? 'ring-2 ring-[#E87D2F] border-[#E87D2F]' : '',
      ].join(' ')}
    >
      {/* Hidden local file re-attach input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onAttachLocalFile(tile.id, file);
          e.target.value = '';
        }}
      />

      {/* Media viewport */}
      <div
        className={[
          'absolute inset-0 w-full h-full transition-[filter] duration-200',
          shouldBlur ? 'blur-2xl scale-105' : '',
        ].join(' ')}
      >
        {isHtml5 ? (
          mediaError ? (
            <div className="flex flex-col items-center justify-center w-full h-full p-5 text-center bg-[#13171D]">
              <p className="text-sm font-medium text-[#F1F5F9] max-w-xs">
                {mediaError}
              </p>
              <p className="mt-1.5 text-xs text-[#94A3B8] max-w-sm">
                {tile.playbackType === 'local'
                  ? `Select "${tile.localFileName || tile.title}" again from your computer.`
                  : 'Expiring links can be updated inline without removing this slot.'}
              </p>
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {tile.playbackType === 'local' ? (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-[#E87D2F] text-[#0B0D10] hover:bg-[#F28D42] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Select File
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setMediaError(null);
                        setReloadNonce((n) => n + 1);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-[#181D25] border border-[#242B36] text-[#F1F5F9] hover:border-[#3A4556] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Retry
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickSwapValue(tile.originalUrl);
                        setShowQuickSwap(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-[#E87D2F] text-[#0B0D10] hover:bg-[#F28D42] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      Update Link
                    </button>
                  </>
                )}
                {canOpenOriginal && (
                  <a
                    href={tile.originalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-[#181D25] border border-[#242B36] text-[#F1F5F9] hover:border-[#3A4556] transition-colors whitespace-nowrap shrink-0"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open Original
                  </a>
                )}
              </div>
            </div>
          ) : (
            <video
              ref={videoRef}
              controls
              playsInline
              autoPlay
              muted={effectiveMuted}
              loop={tile.loop}
              onError={() =>
                setMediaError(
                  tile.playbackType === 'local'
                    ? 'Could not decode this local video file.'
                    : 'Stream failed to load, expired, or was blocked by CORS.'
                )
              }
              className="w-full h-full object-contain bg-[#0B0D10]"
            />
          )
        ) : (
          <>
            {!iframeLoaded && (
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#13171D] text-center p-4">
                <p className="text-xs font-medium text-[#94A3B8]">
                  Loading {tile.sourceLabel} stream…
                </p>
                {canOpenOriginal && (
                  <a
                    href={tile.originalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-3 inline-flex items-center gap-1.5 text-xs text-[#E87D2F] hover:text-[#F28D42] transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Blocked? Open Original
                  </a>
                )}
              </div>
            )}
            <iframe
              key={`${tile.id}_${reloadNonce}_${effectiveMuted ? 'm' : 'u'}`}
              src={iframeSrc}
              title={tile.title}
              allow="autoplay; fullscreen; picture-in-picture; encrypted-media; clipboard-write"
              allowFullScreen
              referrerPolicy="no-referrer-when-downgrade"
              onLoad={() => setIframeLoaded(true)}
              className={[
                'relative z-10 w-full h-full border-0 bg-transparent',
                isAnyDragging ? 'pointer-events-none' : '',
              ].join(' ')}
            />
          </>
        )}
      </div>

      {/* Privacy blur overlay label */}
      {shouldBlur && (
        <button
          type="button"
          onClick={() => onToggleBlur(tile.id)}
          className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#0B0D10]/55 text-center transition-opacity cursor-pointer"
        >
          <EyeOff className="w-5 h-5 text-[#94A3B8]" />
          <span className="mt-2 text-xs font-medium text-[#F1F5F9]">
            {tile.title}
          </span>
          <span className="mt-1 text-[11px] text-[#94A3B8]">
            Hover to peek · Click to reveal
          </span>
        </button>
      )}

      {/* Drag-over replacement/swap target hint */}
      {isDragOver && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-[#0B0D10]/70">
          <span className="text-xs font-medium text-[#E87D2F]">
            Drop to swap or replace slot {slotNumber}
          </span>
        </div>
      )}

      {/* Hover top chrome bar with dark scrim */}
      <div
        onDoubleClick={() => onToggleFocus(tile.id)}
        className={[
          'absolute top-0 inset-x-0 z-30 flex items-center justify-between gap-2 px-3 py-2 bg-gradient-to-b from-black/90 via-black/60 to-transparent transition-opacity duration-150',
          showQuickSwap || isSolo
            ? 'opacity-100'
            : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100',
        ].join(' ')}
      >
        {/* Left: title & quiet unboxed metadata */}
        <div className="min-w-0 flex-1 cursor-grab active:cursor-grabbing">
          <p className="truncate text-xs font-semibold text-[#F1F5F9] leading-tight">
            {tile.title}
          </p>
          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#CBD5E1] font-mono tabular-nums truncate">
            <span>{slotNumber}</span>
            <span aria-hidden="true">·</span>
            <span className="font-sans">{tile.sourceLabel || playbackTypeLabel(tile.playbackType)}</span>
            {isSolo ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[#E87D2F] font-sans font-medium">Solo</span>
              </>
            ) : effectiveMuted ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-sans">Muted</span>
              </>
            ) : null}
          </div>
        </div>

        {/* Right: compact tile actions */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => onToggleMute(tile.id)}
            title={effectiveMuted ? 'Unmute tile' : 'Mute tile'}
            className="p-1.5 rounded text-[#E2E8F0] hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
          >
            {effectiveMuted ? (
              <VolumeX className="w-3.5 h-3.5" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onToggleSolo(tile.id)}
            title={isSolo ? 'Exit audio solo' : 'Solo audio (mute all others)'}
            className={[
              'p-1.5 rounded transition-colors cursor-pointer',
              isSolo
                ? 'bg-[#E87D2F] text-[#0B0D10]'
                : 'text-[#E2E8F0] hover:bg-white/15 hover:text-white',
            ].join(' ')}
          >
            <Headphones className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onToggleFocus(tile.id)}
            title={isFocused ? 'Exit focus view' : 'Focus this tile'}
            className={[
              'p-1.5 rounded transition-colors cursor-pointer',
              isFocused
                ? 'text-[#E87D2F] hover:bg-white/15'
                : 'text-[#E2E8F0] hover:bg-white/15 hover:text-white',
            ].join(' ')}
          >
            {isFocused ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
          </button>

          {isHtml5 && (
            <>
              <button
                type="button"
                onClick={() => onUpdateTile(tile.id, { loop: !tile.loop })}
                title={tile.loop ? 'Loop enabled' : 'Loop disabled'}
                className={[
                  'p-1.5 rounded transition-colors cursor-pointer',
                  tile.loop
                    ? 'text-[#E87D2F] hover:bg-white/15'
                    : 'text-[#94A3B8] hover:bg-white/15 hover:text-white',
                ].join(' ')}
              >
                <Repeat className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleCycleSpeed}
                title="Cycle playback speed"
                className="px-1.5 py-1 rounded text-[11px] font-mono tabular-nums text-[#E2E8F0] hover:bg-white/15 transition-colors cursor-pointer"
              >
                {tile.playbackRate}×
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => onToggleBlur(tile.id)}
            title={effectiveBlurred ? 'Unblur tile' : 'Blur tile'}
            className="p-1.5 rounded text-[#E2E8F0] hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
          >
            {effectiveBlurred ? (
              <Eye className="w-3.5 h-3.5" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setQuickSwapValue(tile.originalUrl);
              setShowQuickSwap((v) => !v);
            }}
            title="Quick swap URL"
            className={[
              'p-1.5 rounded transition-colors cursor-pointer',
              showQuickSwap
                ? 'bg-white/20 text-white'
                : 'text-[#E2E8F0] hover:bg-white/15 hover:text-white',
            ].join(' ')}
          >
            <Link2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setMediaError(null);
              setReloadNonce((n) => n + 1);
            }}
            title="Reload stream"
            className="p-1.5 rounded text-[#E2E8F0] hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          {canOpenOriginal && (
            <a
              href={tile.originalUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Open original page"
              className="p-1.5 rounded text-[#E2E8F0] hover:bg-white/15 hover:text-white transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}

          <button
            type="button"
            onClick={() => onEdit(tile)}
            title="Edit tile details"
            className="p-1.5 rounded text-[#E2E8F0] hover:bg-white/15 hover:text-white transition-colors cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => onRemove(tile.id)}
            title="Remove tile"
            className="p-1.5 rounded text-[#E2E8F0] hover:bg-[#DC2626]/85 hover:text-white transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Inline Quick Swap URL bar */}
      {showQuickSwap && (
        <form
          onSubmit={handleQuickSwapSubmit}
          className="absolute top-12 inset-x-2 z-40 flex items-center gap-1.5 p-1.5 rounded-md bg-[#13171D]/95 border border-[#242B36] shadow-lg"
        >
          <input
            type="text"
            autoFocus
            value={quickSwapValue}
            onChange={(e) => setQuickSwapValue(e.target.value)}
            placeholder="Paste updated link, HLS URL, or iframe…"
            className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-[#0B0D10] border border-[#242B36] rounded text-[#F1F5F9] placeholder-[#64748B] focus:border-[#E87D2F] focus:outline-none"
          />
          <button
            type="submit"
            title="Apply new URL"
            className="p-1.5 rounded bg-[#E87D2F] text-[#0B0D10] hover:bg-[#F28D42] transition-colors cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowQuickSwap(false)}
            title="Cancel"
            className="p-1.5 rounded text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#181D25] transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </form>
      )}
    </div>
  );
};
