import React, { useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Download,
  Pin,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AppDefaults,
  CustomUrlTemplate,
  LayoutMode,
  WallSnapshot,
  WorkspaceMode,
} from '../types';
import { createId, formatHotkeyDisplay } from '../lib/parser';
import { buildBookmarkletCode, layoutLabel, workspaceLabel } from '../lib/presets';

type DrawerTab = 'walls' | 'defaults' | 'connect';

interface WallsDrawerProps {
  initialTab?: DrawerTab;
  activeWorkspace: WorkspaceMode;
  activeWallId: string;
  walls: WallSnapshot[];
  defaults: AppDefaults;
  onClose: () => void;
  onSelectWall: (wallId: string) => void;
  onCreateWall: (workspace: WorkspaceMode, name: string, duplicateFromActive?: boolean) => void;
  onRenameWall: (wallId: string, name: string) => void;
  onDeleteWall: (wallId: string) => void;
  onPinDefaultWall: (wallId: string) => void;
  onUpdateDefaults: (patch: Partial<AppDefaults>) => void;
  onResetDefaults: () => void;
  onClearAllWalls: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onNotify: (msg: string, tone?: 'neutral' | 'success' | 'error') => void;
}

const LAYOUTS: LayoutMode[] = ['auto', 'focus', 'grid-2', 'grid-3', 'grid-4', 'cinema'];
const WORKSPACES: WorkspaceMode[] = ['sfw', 'private', 'direct'];

export const WallsDrawer: React.FC<WallsDrawerProps> = ({
  initialTab = 'walls',
  activeWorkspace,
  activeWallId,
  walls,
  defaults,
  onClose,
  onSelectWall,
  onCreateWall,
  onRenameWall,
  onDeleteWall,
  onPinDefaultWall,
  onUpdateDefaults,
  onResetDefaults,
  onClearAllWalls,
  onExportJson,
  onImportJson,
  onNotify,
}) => {
  const [tab, setTab] = useState<DrawerTab>(initialTab);
  const [newWallName, setNewWallName] = useState('');
  const [editingWallId, setEditingWallId] = useState<string | null>(null);
  const [editingWallName, setEditingWallName] = useState('');
  const [recordingHotkey, setRecordingHotkey] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [copiedBookmarklet, setCopiedBookmarklet] = useState(false);
  const [bookmarkletWs, setBookmarkletWs] = useState<WorkspaceMode>(activeWorkspace);
  const [tplLabel, setTplLabel] = useState('');
  const [tplDomain, setTplDomain] = useState('');
  const [tplPattern, setTplPattern] = useState('');
  const importInputRef = useRef<HTMLInputElement | null>(null);

  const bookmarkletCode = buildBookmarkletCode(bookmarkletWs);

  const handleCreateWall = (e: React.FormEvent, duplicate = false) => {
    e.preventDefault();
    const label = newWallName.trim() || `${workspaceLabel(activeWorkspace)} ${walls.filter((w) => w.workspace === activeWorkspace).length + 1}`;
    onCreateWall(activeWorkspace, label, duplicate);
    setNewWallName('');
  };

  const handleHotkeyCapture = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!recordingHotkey) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') {
      setRecordingHotkey(false);
      return;
    }
    if (['Alt', 'Shift', 'Control', 'Meta'].includes(e.key)) return;
    const mods: string[] = [];
    if (e.ctrlKey) mods.push('Control');
    if (e.altKey) mods.push('Alt');
    if (e.shiftKey) mods.push('Shift');
    if (e.metaKey) mods.push('Meta');
    if (mods.length === 0) {
      onNotify('Hold Alt, Ctrl, or Shift with a key for the panic shortcut.', 'error');
      return;
    }
    const combo = [...mods, e.code].join('+');
    onUpdateDefaults({ panicHotkey: combo });
    setRecordingHotkey(false);
    onNotify(`Panic hotkey set to ${formatHotkeyDisplay(combo)}`, 'success');
  };

  const handleCopyBookmarklet = async () => {
    try {
      await navigator.clipboard.writeText(bookmarkletCode);
      setCopiedBookmarklet(true);
      onNotify('Bookmarklet copied to clipboard.', 'success');
      setTimeout(() => setCopiedBookmarklet(false), 1800);
    } catch {
      onNotify('Copy failed—select the code below manually.', 'error');
    }
  };

  const handleAddTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplLabel.trim() || !tplDomain.trim() || !tplPattern.includes('{id}')) {
      onNotify('Include label, domain, and an embed URL template with {id}.', 'error');
      return;
    }
    const next: CustomUrlTemplate = {
      id: createId('tpl'),
      label: tplLabel.trim(),
      domainMatch: tplDomain.trim(),
      embedTemplate: tplPattern.trim(),
    };
    onUpdateDefaults({ customTemplates: [...defaults.customTemplates, next] });
    setTplLabel('');
    setTplDomain('');
    setTplPattern('');
    onNotify(`Added source template "${next.label}".`, 'success');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/65"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="flex flex-col w-full max-w-md h-full bg-[#13171D] border-l border-[#242B36] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#242B36]">
          <h2 className="font-display text-base font-semibold text-[#F1F5F9]">
            Walls & Defaults
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#181D25] transition-colors cursor-pointer"
            aria-label="Close drawer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented tabs */}
        <div className="px-5 pt-3 pb-2 border-b border-[#242B36]">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0B0D10] border border-[#242B36]">
            {([
              ['walls', 'Walls'],
              ['defaults', 'Defaults'],
              ['connect', 'Connect'],
            ] as [DrawerTab, string][]).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={[
                  'py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap',
                  tab === id
                    ? 'bg-[#181D25] text-[#F1F5F9]'
                    : 'text-[#94A3B8] hover:text-[#F1F5F9]',
                ].join(' ')}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Drawer body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
          {tab === 'walls' && (
            <>
              {/* Create or Save As snapshot */}
              <form onSubmit={(e) => handleCreateWall(e, false)} className="space-y-2.5">
                <label className="block text-xs font-medium text-[#94A3B8]">
                  New wall in {workspaceLabel(activeWorkspace)}
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newWallName}
                    onChange={(e) => setNewWallName(e.target.value)}
                    placeholder="Wall name (e.g. Weekend Setup)"
                    className="flex-1 min-w-0 px-3 py-2 text-xs rounded-md bg-[#0B0D10] border border-[#242B36] text-[#F1F5F9] placeholder-[#64748B] focus:border-[#E87D2F] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold rounded-md bg-[#E87D2F] text-[#0B0D10] hover:bg-[#F28D42] transition-colors shrink-0 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Empty
                  </button>
                </div>
                <button
                  type="button"
                  onClick={(e) => handleCreateWall(e, true)}
                  className="text-xs text-[#E87D2F] hover:text-[#F28D42] transition-colors cursor-pointer"
                >
                  Save current tiles as a new snapshot
                </button>
              </form>

              {/* Walls grouped by workspace */}
              <div className="space-y-5">
                {WORKSPACES.map((ws) => {
                  const wsWalls = walls.filter((w) => w.workspace === ws);
                  return (
                    <div key={ws} className="space-y-2">
                      <div className="flex items-center justify-between text-xs text-[#94A3B8]">
                        <span className="font-medium text-[#CBD5E1]">
                          {workspaceLabel(ws)}
                        </span>
                        <span className="font-mono tabular-nums text-[11px] text-[#64748B]">
                          {wsWalls.length} {wsWalls.length === 1 ? 'wall' : 'walls'}
                        </span>
                      </div>
                      <div className="divide-y divide-[#242B36] rounded-lg border border-[#242B36] bg-[#0B0D10]">
                        {wsWalls.map((wall) => {
                          const isActive = wall.id === activeWallId;
                          const isEditing = editingWallId === wall.id;
                          return (
                            <div
                              key={wall.id}
                              className={[
                                'flex items-center justify-between gap-2 px-3 py-2.5 transition-colors',
                                isActive ? 'bg-[#181D25]/80' : 'hover:bg-[#13171D]',
                              ].join(' ')}
                            >
                              {isEditing ? (
                                <form
                                  onSubmit={(e) => {
                                    e.preventDefault();
                                    if (editingWallName.trim()) {
                                      onRenameWall(wall.id, editingWallName.trim());
                                    }
                                    setEditingWallId(null);
                                  }}
                                  className="flex-1 flex items-center gap-1.5"
                                >
                                  <input
                                    type="text"
                                    autoFocus
                                    value={editingWallName}
                                    onChange={(e) => setEditingWallName(e.target.value)}
                                    onBlur={() => setEditingWallId(null)}
                                    className="flex-1 min-w-0 px-2 py-1 text-xs rounded bg-[#0B0D10] border border-[#E87D2F] text-[#F1F5F9] focus:outline-none"
                                  />
                                </form>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onSelectWall(wall.id)}
                                  className="flex-1 min-w-0 text-left cursor-pointer"
                                >
                                  <p
                                    className={[
                                      'text-xs font-medium truncate',
                                      isActive ? 'text-[#E87D2F]' : 'text-[#F1F5F9]',
                                    ].join(' ')}
                                  >
                                    {wall.name}
                                  </p>
                                  <p className="mt-0.5 text-[11px] text-[#64748B] font-mono tabular-nums">
                                    {wall.tiles.length} {wall.tiles.length === 1 ? 'stream' : 'streams'} ·{' '}
                                    <span className="font-sans">{layoutLabel(wall.layout)}</span>
                                    {wall.isDefaultForWorkspace && (
                                      <>
                                        {' · '}
                                        <span className="font-sans text-[#CBD5E1]">Startup default</span>
                                      </>
                                    )}
                                  </p>
                                </button>
                              )}

                              <div className="flex items-center gap-0.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => onPinDefaultWall(wall.id)}
                                  title={
                                    wall.isDefaultForWorkspace
                                      ? 'Startup default wall'
                                      : 'Set as startup default for workspace'
                                  }
                                  className={[
                                    'p-1.5 rounded transition-colors cursor-pointer',
                                    wall.isDefaultForWorkspace
                                      ? 'text-[#E87D2F]'
                                      : 'text-[#64748B] hover:text-[#F1F5F9] hover:bg-[#181D25]',
                                  ].join(' ')}
                                >
                                  <Pin className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingWallId(wall.id);
                                    setEditingWallName(wall.name);
                                  }}
                                  title="Rename wall"
                                  className="px-1.5 py-1 text-[11px] text-[#94A3B8] hover:text-[#F1F5F9] hover:bg-[#181D25] rounded transition-colors cursor-pointer"
                                >
                                  Rename
                                </button>
                                {wsWalls.length > 1 && (
                                  <button
                                    type="button"
                                    onClick={() => onDeleteWall(wall.id)}
                                    title="Delete wall"
                                    className="p-1.5 rounded text-[#64748B] hover:text-[#F87171] hover:bg-[#181D25] transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* JSON Backup */}
              <div className="pt-4 border-t border-[#242B36] space-y-2.5">
                <h3 className="text-xs font-medium text-[#CBD5E1]">Local Backup</h3>
                <p className="text-[11px] text-[#94A3B8] leading-relaxed">
                  All walls and defaults stay privately in this browser. Export a JSON file to back up or move between devices.
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onExportJson}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-[#181D25] border border-[#242B36] text-[#F1F5F9] hover:border-[#3A4556] transition-colors cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => importInputRef.current?.click()}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-[#181D25] border border-[#242B36] text-[#F1F5F9] hover:border-[#3A4556] transition-colors cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Import JSON
                  </button>
                  <input
                    ref={importInputRef}
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) onImportJson(file);
                      e.target.value = '';
                    }}
                  />
                </div>
              </div>
            </>
          )}

          {tab === 'defaults' && (
            <div className="space-y-5">
              {/* Startup workspace */}
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#CBD5E1]">
                  Startup workspace
                </label>
                <select
                  value={defaults.startupWorkspace}
                  onChange={(e) =>
                    onUpdateDefaults({
                      startupWorkspace: e.target.value as AppDefaults['startupWorkspace'],
                    })
                  }
                  className="w-full px-3 py-2 text-xs rounded-md bg-[#0B0D10] border border-[#242B36] text-[#F1F5F9] focus:border-[#E87D2F] focus:outline-none"
                >
                  <option value="last">Last visited workspace</option>
                  <option value="sfw">SFW Live</option>
                  <option value="private">Private Streams</option>
                  <option value="direct">Direct Video</option>
                </select>
              </div>

              {/* Default layout per workspace */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#CBD5E1]">
                  Default layout per workspace
                </p>
                <div className="space-y-2 rounded-lg border border-[#242B36] bg-[#0B0D10] p-3">
                  {WORKSPACES.map((ws) => (
                    <div key={ws} className="flex items-center justify-between gap-3">
                      <span className="text-xs text-[#94A3B8]">{workspaceLabel(ws)}</span>
                      <select
                        value={defaults.defaultLayoutByWorkspace[ws]}
                        onChange={(e) =>
                          onUpdateDefaults({
                            defaultLayoutByWorkspace: {
                              ...defaults.defaultLayoutByWorkspace,
                              [ws]: e.target.value as LayoutMode,
                            },
                          })
                        }
                        className="px-2.5 py-1 text-xs rounded bg-[#13171D] border border-[#242B36] text-[#F1F5F9] focus:border-[#E87D2F] focus:outline-none"
                      >
                        {LAYOUTS.map((l) => (
                          <option key={l} value={l}>
                            {layoutLabel(l)}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Default blur per workspace */}
              <div className="space-y-2">
                <p className="text-xs font-medium text-[#CBD5E1]">
                  Blur tiles by default
                </p>
                <div className="space-y-2 rounded-lg border border-[#242B36] bg-[#0B0D10] p-3">
                  {WORKSPACES.map((ws) => (
                    <label
                      key={ws}
                      className="flex items-center justify-between gap-3 text-xs text-[#94A3B8] cursor-pointer"
                    >
                      <span>{workspaceLabel(ws)}</span>
                      <input
                        type="checkbox"
                        checked={defaults.defaultBlurByWorkspace[ws]}
                        onChange={(e) =>
                          onUpdateDefaults({
                            defaultBlurByWorkspace: {
                              ...defaults.defaultBlurByWorkspace,
                              [ws]: e.target.checked,
                            },
                          })
                        }
                        className="accent-[#E87D2F] w-4 h-4 cursor-pointer"
                      />
                    </label>
                  ))}
                </div>
              </div>

              {/* New stream defaults */}
              <div className="space-y-2.5">
                <p className="text-xs font-medium text-[#CBD5E1]">New stream defaults</p>
                <div className="space-y-2.5 rounded-lg border border-[#242B36] bg-[#0B0D10] p-3">
                  <label className="flex items-center justify-between gap-3 text-xs text-[#94A3B8] cursor-pointer">
                    <span>Mute newly added streams</span>
                    <input
                      type="checkbox"
                      checked={defaults.defaultMuteOnAdd}
                      onChange={(e) => onUpdateDefaults({ defaultMuteOnAdd: e.target.checked })}
                      className="accent-[#E87D2F] w-4 h-4 cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-3 text-xs text-[#94A3B8] cursor-pointer">
                    <span>Loop direct & local videos</span>
                    <input
                      type="checkbox"
                      checked={defaults.defaultLoopDirect}
                      onChange={(e) => onUpdateDefaults({ defaultLoopDirect: e.target.checked })}
                      className="accent-[#E87D2F] w-4 h-4 cursor-pointer"
                    />
                  </label>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-[#94A3B8]">Default video speed</span>
                    <select
                      value={defaults.defaultPlaybackRate}
                      onChange={(e) =>
                        onUpdateDefaults({ defaultPlaybackRate: Number(e.target.value) })
                      }
                      className="px-2.5 py-1 text-xs font-mono tabular-nums rounded bg-[#13171D] border border-[#242B36] text-[#F1F5F9] focus:border-[#E87D2F] focus:outline-none"
                    >
                      {[0.75, 1, 1.25, 1.5, 2].map((rate) => (
                        <option key={rate} value={rate}>
                          {rate}×
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Privacy & Panic hotkey */}
              <div className="space-y-2.5">
                <p className="text-xs font-medium text-[#CBD5E1]">Privacy & controls</p>
                <div className="space-y-2.5 rounded-lg border border-[#242B36] bg-[#0B0D10] p-3">
                  <label className="flex items-center justify-between gap-3 text-xs text-[#94A3B8] cursor-pointer">
                    <span>Hide chrome on launch</span>
                    <input
                      type="checkbox"
                      checked={defaults.hideChromeOnLaunch}
                      onChange={(e) =>
                        onUpdateDefaults({ hideChromeOnLaunch: e.target.checked })
                      }
                      className="accent-[#E87D2F] w-4 h-4 cursor-pointer"
                    />
                  </label>
                  <label className="flex items-center justify-between gap-3 text-xs text-[#94A3B8] cursor-pointer">
                    <span>Confirm before entering Private Streams</span>
                    <input
                      type="checkbox"
                      checked={defaults.privateEntryConfirm}
                      onChange={(e) =>
                        onUpdateDefaults({ privateEntryConfirm: e.target.checked })
                      }
                      className="accent-[#E87D2F] w-4 h-4 cursor-pointer"
                    />
                  </label>
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <span className="text-xs text-[#94A3B8]">Panic hide hotkey</span>
                    <button
                      type="button"
                      onClick={() => setRecordingHotkey((v) => !v)}
                      onKeyDown={handleHotkeyCapture}
                      className={[
                        'px-3 py-1.5 text-xs font-mono rounded-md border transition-colors cursor-pointer whitespace-nowrap',
                        recordingHotkey
                          ? 'border-[#E87D2F] bg-[#E87D2F]/15 text-[#E87D2F]'
                          : 'border-[#242B36] bg-[#13171D] text-[#F1F5F9] hover:border-[#3A4556]',
                      ].join(' ')}
                    >
                      {recordingHotkey
                        ? 'Press combo…'
                        : formatHotkeyDisplay(defaults.panicHotkey)}
                    </button>
                  </div>
                </div>
              </div>

              {/* Resets */}
              <div className="pt-4 border-t border-[#242B36] space-y-2">
                <button
                  type="button"
                  onClick={onResetDefaults}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md bg-[#181D25] border border-[#242B36] text-[#F1F5F9] hover:border-[#3A4556] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset defaults only (keeps saved walls)
                </button>
                {confirmClearAll ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onClearAllWalls();
                        setConfirmClearAll(false);
                      }}
                      className="flex-1 px-3 py-2 text-xs font-medium rounded-md bg-[#DC2626] text-white hover:bg-[#B91C1C] transition-colors cursor-pointer"
                    >
                      Confirm clear all walls
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearAll(false)}
                      className="px-3 py-2 text-xs text-[#94A3B8] hover:text-[#F1F5F9] transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(true)}
                    className="w-full px-3 py-2 text-xs text-[#F87171] hover:bg-[#DC2626]/10 rounded-md transition-colors cursor-pointer"
                  >
                    Clear all saved walls
                  </button>
                )}
              </div>
            </div>
          )}

          {tab === 'connect' && (
            <div className="space-y-6">
              {/* Bookmarklet companion */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-medium text-[#CBD5E1] flex items-center gap-1.5">
                    <Bookmark className="w-3.5 h-3.5 text-[#E87D2F]" />
                    Send-to-StreamWall bookmarklet
                  </h3>
                  <select
                    value={bookmarkletWs}
                    onChange={(e) => setBookmarkletWs(e.target.value as WorkspaceMode)}
                    className="px-2 py-1 text-[11px] rounded bg-[#0B0D10] border border-[#242B36] text-[#CBD5E1] focus:outline-none"
                  >
                    <option value="private">Private Streams</option>
                    <option value="sfw">SFW Live</option>
                    <option value="direct">Direct Video</option>
                  </select>
                </div>
                <p className="text-[11px] text-[#94A3B8] leading-relaxed">
                  Save this as a browser bookmark. Clicking it on any site opens StreamWall and adds the current page using a local URL hash (<code className="font-mono text-[#CBD5E1]">#add=…</code>) — never sent to a server.
                </p>
                <div className="rounded-md bg-[#0B0D10] border border-[#242B36] p-2.5 font-mono text-[10px] text-[#94A3B8] break-all leading-relaxed max-h-24 overflow-y-auto">
                  {bookmarkletCode}
                </div>
                <button
                  type="button"
                  onClick={handleCopyBookmarklet}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md bg-[#E87D2F] text-[#0B0D10] hover:bg-[#F28D42] transition-colors cursor-pointer"
                >
                  {copiedBookmarklet ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy Bookmarklet
                    </>
                  )}
                </button>
              </div>

              {/* Site compatibility note */}
              <div className="pt-4 border-t border-[#242B36] space-y-2">
                <h3 className="text-xs font-medium text-[#CBD5E1]">
                  How sites connect in the browser
                </h3>
                <ul className="space-y-1.5 text-[11px] text-[#94A3B8] leading-relaxed list-disc pl-4">
                  <li>
                    <strong className="text-[#CBD5E1] font-medium">YouTube, Twitch &amp; Kick:</strong> Auto-converted to official embeds (Twitch receives your live hostname automatically).
                  </li>
                  <li>
                    <strong className="text-[#CBD5E1] font-medium">HLS (.m3u8) &amp; MP4/WebM:</strong> Played natively with audio solo, looping, speed control, and inline URL refresh when tokens expire.
                  </li>
                  <li>
                    <strong className="text-[#CBD5E1] font-medium">Generic embeds / &lt;iframe&gt;:</strong> Safely extracts only the validated <code className="font-mono text-[#CBD5E1]">src</code> URL.
                  </li>
                  <li>
                    <strong className="text-[#CBD5E1] font-medium">Sites blocking frames or CORS:</strong> Use the tile&apos;s Open Original link alongside StreamWall.
                  </li>
                </ul>
              </div>

              {/* Optional custom URL templates */}
              <div className="pt-4 border-t border-[#242B36] space-y-2.5">
                <h3 className="text-xs font-medium text-[#CBD5E1]">
                  Custom URL templates <span className="text-[#64748B] font-normal">(optional)</span>
                </h3>
                <p className="text-[11px] text-[#94A3B8] leading-relaxed">
                  Automatically rewrite links matching a domain into an embed URL using <code className="font-mono text-[#CBD5E1]">{'{id}'}</code> for the last path segment.
                </p>

                {defaults.customTemplates.length > 0 && (
                  <div className="divide-y divide-[#242B36] rounded-md border border-[#242B36] bg-[#0B0D10]">
                    {defaults.customTemplates.map((tpl) => (
                      <div key={tpl.id} className="flex items-center justify-between gap-2 px-3 py-2">
                        <div className="min-w-0">
                          <p className="text-xs text-[#F1F5F9] truncate">{tpl.label}</p>
                          <p className="text-[11px] font-mono text-[#64748B] truncate">
                            {tpl.domainMatch} → {tpl.embedTemplate}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateDefaults({
                              customTemplates: defaults.customTemplates.filter(
                                (t) => t.id !== tpl.id
                              ),
                            })
                          }
                          className="p-1 text-[#64748B] hover:text-[#F87171] transition-colors cursor-pointer"
                          title="Remove template"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={handleAddTemplate} className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={tplLabel}
                      onChange={(e) => setTplLabel(e.target.value)}
                      placeholder="Label (e.g. MySite)"
                      className="px-2.5 py-1.5 text-xs rounded bg-[#0B0D10] border border-[#242B36] text-[#F1F5F9] placeholder-[#64748B] focus:border-[#E87D2F] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={tplDomain}
                      onChange={(e) => setTplDomain(e.target.value)}
                      placeholder="example.com"
                      className="px-2.5 py-1.5 text-xs font-mono rounded bg-[#0B0D10] border border-[#242B36] text-[#F1F5F9] placeholder-[#64748B] focus:border-[#E87D2F] focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={tplPattern}
                      onChange={(e) => setTplPattern(e.target.value)}
                      placeholder="https://example.com/embed/{id}"
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono rounded bg-[#0B0D10] border border-[#242B36] text-[#F1F5F9] placeholder-[#64748B] focus:border-[#E87D2F] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 text-xs font-medium rounded bg-[#181D25] border border-[#242B36] text-[#F1F5F9] hover:border-[#E87D2F] transition-colors shrink-0 cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};
