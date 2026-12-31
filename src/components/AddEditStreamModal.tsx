import React, { useMemo, useRef, useState } from 'react';
import { X, Upload, ExternalLink } from 'lucide-react';
import {
  AppDefaults,
  StreamTile,
  WorkspaceMode,
} from '../types';
import { parseStreamInput, splitBatchInput } from '../lib/parser';
import { workspaceLabel } from '../lib/presets';

interface AddEditStreamModalProps {
  mode: 'add' | 'edit';
  initialWorkspace: WorkspaceMode;
  editingTile?: StreamTile | null;
  defaults: AppDefaults;
  onClose: () => void;
  onAddBatch: (
    rawLines: string[],
    options: {
      workspace: WorkspaceMode;
      customTitle?: string;
      originalUrlOverride?: string;
      groupLabel?: string;
    }
  ) => void;
  onSaveEdit: (tileId: string, rawStreamUrl: string, patch: Partial<StreamTile>) => void;
  onDropLocalFiles: (files: File[], workspace: WorkspaceMode) => void;
}

export const AddEditStreamModal: React.FC<AddEditStreamModalProps> = ({
  mode,
  initialWorkspace,
  editingTile,
  defaults,
  onClose,
  onAddBatch,
  onSaveEdit,
  onDropLocalFiles,
}) => {
  const [workspace, setWorkspace] = useState<WorkspaceMode>(initialWorkspace);
  const [rawInput, setRawInput] = useState(
    mode === 'edit' && editingTile ? editingTile.rawSource || editingTile.playerUrl : ''
  );
  const [title, setTitle] = useState(mode === 'edit' && editingTile ? editingTile.title : '');
  const [originalUrl, setOriginalUrl] = useState(
    mode === 'edit' && editingTile ? editingTile.originalUrl : ''
  );
  const [groupLabel, setGroupLabel] = useState(
    mode === 'edit' && editingTile ? editingTile.groupLabel || '' : ''
  );
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const lines = useMemo(
    () => (mode === 'add' ? splitBatchInput(rawInput) : rawInput.trim() ? [rawInput.trim()] : []),
    [mode, rawInput]
  );

  const previews = useMemo(
    () =>
      lines.map((line) =>
        parseStreamInput(line, {
          muted: defaults.defaultMuteOnAdd,
          customTemplates: defaults.customTemplates,
          originalUrlOverride: lines.length === 1 && originalUrl.trim() ? originalUrl.trim() : undefined,
        })
      ),
    [lines, defaults.defaultMuteOnAdd, defaults.customTemplates, originalUrl]
  );

  const validCount = previews.filter((p) => p.isValid).length;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'edit' && editingTile) {
      const parsed = parseStreamInput(rawInput.trim(), {
        muted: editingTile.muted,
        customTemplates: defaults.customTemplates,
        originalUrlOverride: originalUrl.trim() || undefined,
      });
      if (!parsed.isValid && editingTile.playbackType !== 'local') {
        setError(parsed.error || 'Enter a valid http:// or https:// stream URL.');
        return;
      }
      onSaveEdit(editingTile.id, rawInput.trim(), {
        title: title.trim() || parsed.title || editingTile.title,
        originalUrl: originalUrl.trim() || parsed.originalUrl || editingTile.originalUrl,
        groupLabel: groupLabel.trim() || undefined,
      });
      onClose();
      return;
    }

    if (lines.length === 0) {
      setError('Paste at least one stream link, HLS URL, video URL, or iframe snippet.');
      return;
    }
    if (validCount === 0) {
      setError(previews[0]?.error || 'No valid links detected.');
      return;
    }

    onAddBatch(lines, {
      workspace,
      customTitle: lines.length === 1 && title.trim() ? title.trim() : undefined,
      originalUrlOverride: lines.length === 1 && originalUrl.trim() ? originalUrl.trim() : undefined,
      groupLabel: groupLabel.trim() || undefined,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl rounded-xl bg-[#13171D] border border-[#242B36] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#242B36]">
          <h2 className="font-display text-base font-semibold text-[#F1F5F9]">
            {mode === 'edit' ? 'Edit Stream Tile' : 'Add Streams'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#181D25] transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {mode === 'add' && (
            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-2">
                Target Workspace
              </label>
              <div className="grid grid-cols-3 gap-1.5 p-1 rounded-lg bg-[#0B0D10] border border-[#242B36]">
                {(['sfw', 'private', 'direct'] as WorkspaceMode[]).map((ws) => (
                  <button
                    key={ws}
                    type="button"
                    onClick={() => setWorkspace(ws)}
                    className={[
                      'py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer',
                      workspace === ws
                        ? 'bg-[#181D25] text-[#F1F5F9] border border-[#334155]'
                        : 'text-[#94A3B8] hover:text-[#F1F5F9] border border-transparent',
                    ].join(' ')}
                  >
                    {workspaceLabel(ws)}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="stream-input"
                className="text-xs font-medium text-[#94A3B8]"
              >
                {mode === 'edit'
                  ? 'Stream URL, HLS (.m3u8), or <iframe>'
                  : 'Paste one link, <iframe> snippet, or multiple links (one per line)'}
              </label>
              {mode === 'add' && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 text-xs text-[#E87D2F] hover:text-[#F28D42] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Local video files
                </button>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="video/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  const files = e.target.files ? Array.from(e.target.files) : [];
                  if (files.length > 0) {
                    onDropLocalFiles(files, 'direct');
                    onClose();
                  }
                  e.target.value = '';
                }}
              />
            </div>
            <textarea
              id="stream-input"
              autoFocus
              rows={mode === 'add' ? 4 : 2}
              value={rawInput}
              onChange={(e) => {
                setRawInput(e.target.value);
                setError(null);
              }}
              placeholder={
                workspace === 'direct'
                  ? 'https://example.com/live/stream.m3u8\nhttps://example.com/video.mp4'
                  : 'https://www.youtube.com/watch?v=...\nhttps://www.twitch.tv/channel\n<iframe src="https://..."></iframe>'
              }
              className="w-full px-3 py-2.5 text-xs font-mono leading-relaxed rounded-lg bg-[#0B0D10] border border-[#242B36] text-[#F1F5F9] placeholder-[#475569] focus:border-[#E87D2F] focus:outline-none resize-y"
            />
          </div>

          {/* Live parser feedback */}
          {previews.length > 0 && (
            <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
              {previews.slice(0, 6).map((item, idx) => (
                <div
                  key={`${item.rawSource}_${idx}`}
                  className="flex items-center justify-between gap-3 text-xs px-3 py-1.5 rounded-md bg-[#0B0D10] border border-[#242B36]"
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <span
                      className={[
                        'font-mono text-[11px] shrink-0',
                        item.isValid ? 'text-[#E87D2F]' : 'text-[#DC2626]',
                      ].join(' ')}
                    >
                      {item.isValid ? item.sourceLabel : 'Invalid'}
                    </span>
                    <span aria-hidden="true" className="text-[#475569]">
                      ·
                    </span>
                    <span className="truncate text-[#CBD5E1]">
                      {item.isValid ? item.title : item.error}
                    </span>
                  </div>
                </div>
              ))}
              {previews.length > 6 && (
                <p className="text-[11px] text-[#94A3B8] px-1">
                  +{previews.length - 6} more links queued
                </p>
              )}
            </div>
          )}

          {/* Optional fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <label htmlFor="stream-title" className="block text-xs text-[#94A3B8] mb-1">
                Title <span className="text-[#64748B]">(optional)</span>
              </label>
              <input
                id="stream-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={mode === 'add' && lines.length > 1}
                placeholder={lines.length > 1 ? 'Auto-named per link' : 'Auto-detected if blank'}
                className="w-full px-3 py-2 text-xs rounded-md bg-[#0B0D10] border border-[#242B36] text-[#F1F5F9] placeholder-[#64748B] focus:border-[#E87D2F] focus:outline-none disabled:opacity-50"
              />
            </div>

            <div>
              <label htmlFor="stream-group" className="block text-xs text-[#94A3B8] mb-1">
                Group label <span className="text-[#64748B]">(optional)</span>
              </label>
              <input
                id="stream-group"
                type="text"
                value={groupLabel}
                onChange={(e) => setGroupLabel(e.target.value)}
                placeholder="e.g. Live, Clips, Favorites"
                className="w-full px-3 py-2 text-xs rounded-md bg-[#0B0D10] border border-[#242B36] text-[#F1F5F9] placeholder-[#64748B] focus:border-[#E87D2F] focus:outline-none"
              />
            </div>
          </div>

          {(mode === 'edit' || lines.length <= 1) && (
            <div>
              <label htmlFor="stream-original" className="flex items-center gap-1.5 text-xs text-[#94A3B8] mb-1">
                <span>Original page URL</span>
                <span className="text-[#64748B]">(optional, for Open Original button)</span>
                {originalUrl && /^https?:\/\//i.test(originalUrl) && (
                  <a
                    href={originalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ml-auto inline-flex items-center gap-1 text-[#E87D2F] hover:text-[#F28D42]"
                  >
                    <ExternalLink className="w-3 h-3" />
                    Test
                  </a>
                )}
              </label>
              <input
                id="stream-original"
                type="text"
                value={originalUrl}
                onChange={(e) => setOriginalUrl(e.target.value)}
                placeholder="Defaults to pasted URL"
                className="w-full px-3 py-2 text-xs font-mono rounded-md bg-[#0B0D10] border border-[#242B36] text-[#F1F5F9] placeholder-[#64748B] focus:border-[#E87D2F] focus:outline-none"
              />
            </div>
          )}

          {error && (
            <p className="text-xs text-[#F87171]">{error}</p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#242B36]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium rounded-md text-[#CBD5E1] hover:text-[#F1F5F9] hover:bg-[#181D25] transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-md bg-[#E87D2F] text-[#0B0D10] hover:bg-[#F28D42] transition-colors cursor-pointer whitespace-nowrap"
            >
              {mode === 'edit'
                ? 'Save Changes'
                : validCount > 1
                  ? `Add ${validCount} Streams`
                  : 'Add Stream'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
