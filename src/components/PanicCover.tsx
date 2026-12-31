import React, { useState } from 'react';
import { formatHotkeyDisplay } from '../lib/parser';

interface PanicCoverProps {
  hotkey: string;
  onRestore: () => void;
}

/**
 * Neutral everyday Notes cover shown when Panic Hide is active.
 * All stream iframes and videos are unmounted while this view is visible.
 */
export const PanicCover: React.FC<PanicCoverProps> = ({ hotkey, onRestore }) => {
  const [note, setNote] = useState(
    'Weekly checklist\n\n- Review project timeline and deliverables\n- Sync notes with the team before Friday\n- Update documentation for upcoming release\n- Clean up open browser tabs and bookmarks'
  );

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      <header className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0] bg-white">
        <div className="flex items-center gap-3">
          <h1 className="font-semibold text-base tracking-tight text-[#0F172A]">
            Notes
          </h1>
          <span className="text-xs text-[#64748B]">Draft</span>
        </div>
        <button
          type="button"
          onClick={onRestore}
          title={`Restore (${formatHotkeyDisplay(hotkey)})`}
          className="text-xs text-[#64748B] hover:text-[#0F172A] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          Return ({formatHotkeyDisplay(hotkey)})
        </button>
      </header>
      <main className="flex-1 max-w-3xl w-full mx-auto px-6 py-10">
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          aria-label="Notes scratchpad"
          className="w-full h-[65vh] resize-none bg-transparent text-[15px] leading-7 text-[#1E293B] focus:outline-none"
        />
      </main>
    </div>
  );
};
