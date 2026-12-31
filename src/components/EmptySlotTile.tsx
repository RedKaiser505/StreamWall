import React, { useRef, useState } from 'react';
import { Plus, Upload, ArrowRight } from 'lucide-react';
import { WorkspaceMode } from '../types';

interface EmptySlotTileProps {
  slotIndex: number;
  workspace: WorkspaceMode;
  onAddInput: (raw: string) => void;
  onDropFiles: (files: File[]) => void;
}

export const EmptySlotTile: React.FC<EmptySlotTileProps> = ({
  slotIndex,
  workspace,
  onAddInput,
  onDropFiles,
}) => {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const slotNumber = String(slotIndex + 1).padStart(2, '0');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!value.trim()) return;
    onAddInput(value.trim());
    setValue('');
    setEditing(false);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(true);
  };

  const handleDragLeave = () => {
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const videoFiles = Array.from(e.dataTransfer.files).filter((f) =>
        f.type.startsWith('video/') || /\.(mp4|webm|ogg|mov|m4v)$/i.test(f.name)
      );
      if (videoFiles.length > 0) {
        onDropFiles(videoFiles);
        return;
      }
    }

    const droppedText =
      e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain');
    if (droppedText && droppedText.trim()) {
      onAddInput(droppedText.trim());
    }
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={[
        'group relative flex flex-col items-center justify-center w-full h-full min-h-[160px] rounded-lg border border-dashed transition-colors duration-150 p-5 text-center',
        isDragOver
          ? 'border-[#E87D2F] bg-[#E87D2F]/10'
          : 'border-[#242B36] bg-[#13171D]/60 hover:border-[#3A4556] hover:bg-[#13171D]',
      ].join(' ')}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = e.target.files ? Array.from(e.target.files) : [];
          if (files.length > 0) onDropFiles(files);
          e.target.value = '';
        }}
      />

      <span className="absolute top-2.5 left-3 font-mono text-[11px] tabular-nums text-[#64748B]">
        {slotNumber}
      </span>

      {editing ? (
        <form onSubmit={handleSubmit} className="w-full max-w-sm flex items-center gap-1.5">
          <input
            type="text"
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onBlur={() => {
              if (!value.trim()) setEditing(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setValue('');
                setEditing(false);
              }
            }}
            placeholder={
              workspace === 'direct'
                ? 'Paste .m3u8, .mp4, or video link…'
                : 'Paste link or <iframe> snippet…'
            }
            className="flex-1 min-w-0 px-3 py-2 text-xs rounded-md bg-[#0B0D10] border border-[#242B36] text-[#F1F5F9] placeholder-[#64748B] focus:border-[#E87D2F] focus:outline-none"
          />
          <button
            type="submit"
            title="Add stream"
            className="p-2 rounded-md bg-[#E87D2F] text-[#0B0D10] hover:bg-[#F28D42] transition-colors shrink-0 cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      ) : (
        <div className="flex flex-col items-center">
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="flex items-center justify-center w-9 h-9 rounded-full bg-[#181D25] border border-[#242B36] text-[#94A3B8] group-hover:text-[#F1F5F9] group-hover:border-[#E87D2F]/60 transition-colors cursor-pointer"
            title="Add link to this slot"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="mt-2.5 text-xs font-medium text-[#CBD5E1] hover:text-[#F1F5F9] transition-colors cursor-pointer"
          >
            {isDragOver ? 'Drop link or video file' : 'Paste link or iframe'}
          </button>
          <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[#64748B]">
            <span>Ctrl+V anywhere</span>
            {workspace === 'direct' && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 text-[#94A3B8] hover:text-[#E87D2F] transition-colors cursor-pointer"
                >
                  <Upload className="w-3 h-3" />
                  Browse file
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
