import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookmarkPlus,
  Eye,
  EyeOff,
  Maximize,
  Minimize,
  PanelTopClose,
  PanelTopOpen,
  ShieldAlert,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AppDefaults,
  LayoutMode,
  PersistedState,
  StreamTile as StreamTileType,
  ToastMessage,
  WallSnapshot,
  WorkspaceMode,
} from './types';
import {
  createId,
  formatHotkeyDisplay,
  matchesHotkeyEvent,
  parseStreamInput,
  splitBatchInput,
} from './lib/parser';
import {
  DEFAULT_PREFERENCES,
  createStarterWalls,
  loadPersistedState,
  resolveInitialWallId,
  resolveInitialWorkspace,
  savePersistedState,
  validateImportedState,
} from './lib/storage';
import { SFW_SAMPLE_PRESETS, layoutLabel, workspaceLabel } from './lib/presets';
import { StreamTile } from './components/StreamTile';
import { EmptySlotTile } from './components/EmptySlotTile';
import { AddEditStreamModal } from './components/AddEditStreamModal';
import { WallsDrawer } from './components/WallsDrawer';
import { PanicCover } from './components/PanicCover';

const LAYOUT_OPTIONS: { id: LayoutMode; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'focus', label: 'Focus' },
  { id: 'grid-2', label: '2×2' },
  { id: 'grid-3', label: '3×3' },
  { id: 'grid-4', label: '4×4' },
  { id: 'cinema', label: '1-Up' },
];

export default function App() {
  const [state, setState] = useState<PersistedState>(() => loadPersistedState());
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceMode>(() => {
    const initial = loadPersistedState();
    return resolveInitialWorkspace(initial);
  });
  const [activeWallId, setActiveWallId] = useState<string>(() => {
    const initial = loadPersistedState();
    const ws = resolveInitialWorkspace(initial);
    return resolveInitialWallId(initial, ws);
  });

  // Ephemeral runtime state
  const [soloTileId, setSoloTileId] = useState<string | null>(null);
  const [globalMuted, setGlobalMuted] = useState(false);
  const [workspaceBlur, setWorkspaceBlur] = useState<boolean>(() => {
    const initial = loadPersistedState();
    const ws = resolveInitialWorkspace(initial);
    return initial.defaults.defaultBlurByWorkspace[ws];
  });
  const [chromeHidden, setChromeHidden] = useState<boolean>(() => {
    const initial = loadPersistedState();
    return initial.defaults.hideChromeOnLaunch;
  });
  const [panicActive, setPanicActive] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [privateConfirmed, setPrivateConfirmed] = useState(false);
  const [activeGroupFilter, setActiveGroupFilter] = useState<string>('ALL');

  // Drag & drop state
  const [draggedTileId, setDraggedTileId] = useState<string | null>(null);
  const [dragOverTileId, setDragOverTileId] = useState<string | null>(null);
  const [isGridFileDrag, setIsGridFileDrag] = useState(false);

  // Inputs, modals, drawers
  const [quickInput, setQuickInput] = useState('');
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingTile, setEditingTile] = useState<StreamTileType | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerInitialTab, setDrawerInitialTab] = useState<'walls' | 'defaults' | 'connect'>('walls');
  const [savePopoverOpen, setSavePopoverOpen] = useState(false);
  const [saveWallName, setSaveWallName] = useState('');
  const [saveAsDefault, setSaveAsDefault] = useState(false);

  // Session ObjectURL map for dropped local video files
  const [localObjectUrls, setLocalObjectUrls] = useState<Record<string, string>>({});
  const localUrlsRef = useRef<Record<string, string>>({});

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const gridFileInputRef = useRef<HTMLInputElement | null>(null);

  const notify = useCallback(
    (message: string, tone: ToastMessage['tone'] = 'neutral') => {
      const id = createId('toast');
      setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 2800);
    },
    []
  );

  // Persist state to localStorage on every update
  useEffect(() => {
    savePersistedState(state);
  }, [state]);

  // Keep ObjectURL ref synced for cleanup on unmount
  useEffect(() => {
    localUrlsRef.current = localObjectUrls;
  }, [localObjectUrls]);

  useEffect(() => {
    return () => {
      Object.values(localUrlsRef.current).forEach((url) => {
        URL.revokeObjectURL(url);
      });
    };
  }, []);

  // Track fullscreen changes
  useEffect(() => {
    const handler = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', handler);
    return () => document.removeEventListener('fullscreenchange', handler);
  }, []);

  // Resolve active wall safely
  const activeWall: WallSnapshot = useMemo(() => {
    return (
      state.walls.find((w) => w.id === activeWallId && w.workspace === activeWorkspace) ||
      state.walls.find((w) => w.workspace === activeWorkspace && w.isDefaultForWorkspace) ||
      state.walls.find((w) => w.workspace === activeWorkspace) || {
        id: `wall_${activeWorkspace}_default`,
        name: `${workspaceLabel(activeWorkspace)} Wall`,
        workspace: activeWorkspace,
        tiles: [],
        layout: state.defaults.defaultLayoutByWorkspace[activeWorkspace],
        focusedTileId: null,
        isDefaultForWorkspace: true,
        updatedAt: Date.now(),
      }
    );
  }, [state.walls, state.defaults.defaultLayoutByWorkspace, activeWallId, activeWorkspace]);

  const mutateActiveWall = useCallback(
    (updater: (wall: WallSnapshot) => WallSnapshot) => {
      setState((prev) => ({
        ...prev,
        walls: prev.walls.map((w) =>
          w.id === activeWall.id ? { ...updater(w), updatedAt: Date.now() } : w
        ),
      }));
    },
    [activeWall.id]
  );

  const mutateWallById = useCallback(
    (wallId: string, updater: (wall: WallSnapshot) => WallSnapshot) => {
      setState((prev) => ({
        ...prev,
        walls: prev.walls.map((w) =>
          w.id === wallId ? { ...updater(w), updatedAt: Date.now() } : w
        ),
      }));
    },
    []
  );

  // Switch workspace cleanly
  const handleSwitchWorkspace = useCallback(
    (ws: WorkspaceMode) => {
      const nextWallId = resolveInitialWallId(state, ws);
      setActiveWorkspace(ws);
      setActiveWallId(nextWallId);
      setSoloTileId(null);
      setActiveGroupFilter('ALL');
      setWorkspaceBlur(state.defaults.defaultBlurByWorkspace[ws]);
      setState((prev) => ({
        ...prev,
        defaults: {
          ...prev.defaults,
          lastWorkspace: ws,
        },
      }));
    },
    [state]
  );

  // Build StreamTile from raw string using current AppDefaults
  const createTileFromInput = useCallback(
    (
      raw: string,
      opts?: { customTitle?: string; originalUrlOverride?: string; groupLabel?: string }
    ): StreamTileType | null => {
      const parsed = parseStreamInput(raw, {
        muted: state.defaults.defaultMuteOnAdd,
        customTemplates: state.defaults.customTemplates,
        originalUrlOverride: opts?.originalUrlOverride,
      });
      if (!parsed.isValid) return null;
      return {
        id: createId('tile'),
        title: opts?.customTitle || parsed.title,
        originalUrl: parsed.originalUrl,
        rawSource: parsed.rawSource,
        playerUrl: parsed.playerUrl,
        playbackType: parsed.playbackType,
        sourceLabel: parsed.sourceLabel,
        groupLabel: opts?.groupLabel,
        muted: state.defaults.defaultMuteOnAdd,
        loop: state.defaults.defaultLoopDirect,
        playbackRate: state.defaults.defaultPlaybackRate,
        blurOverride: null,
        createdAt: Date.now(),
      };
    },
    [state.defaults]
  );

  // Add one or more stream links to a target workspace
  const handleAddBatch = useCallback(
    (
      rawLines: string[],
      options: {
        workspace?: WorkspaceMode;
        customTitle?: string;
        originalUrlOverride?: string;
        groupLabel?: string;
      } = {}
    ) => {
      const targetWs = options.workspace ?? activeWorkspace;
      const targetWallId =
        targetWs === activeWorkspace
          ? activeWall.id
          : resolveInitialWallId(state, targetWs);

      const newTiles: StreamTileType[] = [];
      let skipped = 0;
      for (const line of rawLines) {
        const tile = createTileFromInput(line, {
          customTitle: rawLines.length === 1 ? options.customTitle : undefined,
          originalUrlOverride:
            rawLines.length === 1 ? options.originalUrlOverride : undefined,
          groupLabel: options.groupLabel,
        });
        if (tile) newTiles.push(tile);
        else skipped++;
      }

      if (newTiles.length === 0) {
        notify('Could not find a valid http:// or https:// link.', 'error');
        return;
      }

      mutateWallById(targetWallId, (wall) => ({
        ...wall,
        tiles: [...wall.tiles, ...newTiles],
      }));

      if (targetWs !== activeWorkspace) {
        setActiveWorkspace(targetWs);
        setActiveWallId(targetWallId);
        setWorkspaceBlur(state.defaults.defaultBlurByWorkspace[targetWs]);
        setActiveGroupFilter('ALL');
      }

      if (skipped > 0) {
        notify(
          `Added ${newTiles.length} ${newTiles.length === 1 ? 'stream' : 'streams'} (${skipped} invalid skipped).`,
          'success'
        );
      } else {
        notify(
          newTiles.length === 1
            ? `Added "${newTiles[0].title}".`
            : `Added ${newTiles.length} streams.`,
          'success'
        );
      }
    },
    [activeWorkspace, activeWall.id, createTileFromInput, mutateWallById, notify, state]
  );

  // Add dropped local video files
  const handleAddLocalFiles = useCallback(
    (files: File[], targetWs: WorkspaceMode = activeWorkspace) => {
      const videoFiles = files.filter(
        (f) => f.type.startsWith('video/') || /\.(mp4|webm|ogg|mov|m4v)$/i.test(f.name)
      );
      if (videoFiles.length === 0) {
        notify('No supported video files found.', 'error');
        return;
      }

      const targetWallId =
        targetWs === activeWorkspace
          ? activeWall.id
          : resolveInitialWallId(state, targetWs);

      const urlPatch: Record<string, string> = {};
      const tiles: StreamTileType[] = videoFiles.map((file) => {
        const id = createId('tile');
        urlPatch[id] = URL.createObjectURL(file);
        return {
          id,
          title: file.name.replace(/\.(mp4|webm|ogg|mov|m4v)$/i, ''),
          originalUrl: '',
          rawSource: file.name,
          playerUrl: `local://${file.name}`,
          playbackType: 'local',
          sourceLabel: 'Local File',
          muted: state.defaults.defaultMuteOnAdd,
          loop: state.defaults.defaultLoopDirect,
          playbackRate: state.defaults.defaultPlaybackRate,
          blurOverride: null,
          localFileName: file.name,
          createdAt: Date.now(),
        };
      });

      setLocalObjectUrls((prev) => ({ ...prev, ...urlPatch }));
      mutateWallById(targetWallId, (wall) => ({
        ...wall,
        tiles: [...wall.tiles, ...tiles],
      }));

      if (targetWs !== activeWorkspace) {
        setActiveWorkspace(targetWs);
        setActiveWallId(targetWallId);
        setWorkspaceBlur(state.defaults.defaultBlurByWorkspace[targetWs]);
      }

      notify(
        tiles.length === 1
          ? `Loaded "${tiles[0].title}".`
          : `Loaded ${tiles.length} local video files.`,
        'success'
      );
    },
    [activeWorkspace, activeWall.id, mutateWallById, notify, state]
  );

  // Re-attach local file to an existing tile
  const handleAttachLocalFileToTile = useCallback(
    (tileId: string, file: File) => {
      const nextUrl = URL.createObjectURL(file);
      setLocalObjectUrls((prev) => {
        if (prev[tileId]) URL.revokeObjectURL(prev[tileId]);
        return { ...prev, [tileId]: nextUrl };
      });
      mutateActiveWall((wall) => ({
        ...wall,
        tiles: wall.tiles.map((t) =>
          t.id === tileId
            ? {
                ...t,
                title: file.name.replace(/\.(mp4|webm|ogg|mov|m4v)$/i, ''),
                localFileName: file.name,
                playerUrl: `local://${file.name}`,
                playbackType: 'local',
                sourceLabel: 'Local File',
              }
            : t
        ),
      }));
      notify(`Attached "${file.name}".`, 'success');
    },
    [mutateActiveWall, notify]
  );

  // Quick-add input submit
  const handleQuickAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const lines = splitBatchInput(quickInput);
    if (lines.length === 0) return;
    handleAddBatch(lines, { workspace: activeWorkspace });
    setQuickInput('');
  };

  // Global paste-to-grid (when not typing inside an input/textarea)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (panicActive || addModalOpen || drawerOpen) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      const text = e.clipboardData?.getData('text/plain') || '';
      const lines = splitBatchInput(text);
      if (lines.length === 0) return;
      const hasValid = lines.some(
        (l) => parseStreamInput(l, { customTemplates: state.defaults.customTemplates }).isValid
      );
      if (!hasValid) return;
      e.preventDefault();
      handleAddBatch(lines, { workspace: activeWorkspace });
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [
    panicActive,
    addModalOpen,
    drawerOpen,
    activeWorkspace,
    handleAddBatch,
    state.defaults.customTemplates,
  ]);

  // Global panic hide hotkey
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!panicActive) {
        const target = e.target as HTMLElement | null;
        const isTyping =
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable);
        if (isTyping) return;
      }

      if (matchesHotkeyEvent(e, state.defaults.panicHotkey)) {
        e.preventDefault();
        setPanicActive((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [state.defaults.panicHotkey, panicActive]);

  // Bookmarklet URL hash bridge (#add=<encoded>&ws=<mode>&title=<title>)
  useEffect(() => {
    const processHash = () => {
      const hash = window.location.hash;
      if (!hash || !hash.includes('add=')) return;
      const params = new URLSearchParams(hash.slice(1));
      const addUrl = params.get('add');
      if (!addUrl) return;
      const wsParam = params.get('ws');
      const titleParam = params.get('title') || undefined;
      const targetWs: WorkspaceMode =
        wsParam === 'sfw' || wsParam === 'private' || wsParam === 'direct'
          ? wsParam
          : activeWorkspace;

      handleAddBatch([addUrl], {
        workspace: targetWs,
        customTitle: titleParam && titleParam.trim() ? titleParam.trim() : undefined,
      });

      // Clear hash cleanly without triggering navigation
      window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
    };

    processHash();
    window.addEventListener('hashchange', processHash);
    return () => window.removeEventListener('hashchange', processHash);
  }, [activeWorkspace, handleAddBatch]);

  // Tile actions
  const handleToggleMute = (tileId: string) => {
    if (soloTileId === tileId) {
      setSoloTileId(null);
    }
    if (globalMuted) setGlobalMuted(false);
    mutateActiveWall((wall) => ({
      ...wall,
      tiles: wall.tiles.map((t) => (t.id === tileId ? { ...t, muted: !t.muted } : t)),
    }));
  };

  const handleToggleSolo = (tileId: string) => {
    setGlobalMuted(false);
    setSoloTileId((prev) => {
      const next = prev === tileId ? null : tileId;
      if (next) {
        const target = activeWall.tiles.find((t) => t.id === tileId);
        if (target) notify(`Solo audio: ${target.title}`);
      } else {
        notify('Audio solo cleared');
      }
      return next;
    });
  };

  const handleToggleFocus = (tileId: string) => {
    mutateActiveWall((wall) => {
      if (wall.layout === 'focus' && wall.focusedTileId === tileId) {
        return { ...wall, layout: 'auto', focusedTileId: null };
      }
      return { ...wall, layout: 'focus', focusedTileId: tileId };
    });
  };

  const handleToggleTileBlur = (tileId: string) => {
    mutateActiveWall((wall) => ({
      ...wall,
      tiles: wall.tiles.map((t) => {
        if (t.id !== tileId) return t;
        const currentlyBlurred = t.blurOverride ?? workspaceBlur;
        return { ...t, blurOverride: !currentlyBlurred };
      }),
    }));
  };

  const handleUpdateTile = (tileId: string, patch: Partial<StreamTileType>) => {
    mutateActiveWall((wall) => ({
      ...wall,
      tiles: wall.tiles.map((t) => (t.id === tileId ? { ...t, ...patch } : t)),
    }));
  };

  const handleQuickSwapUrl = (tileId: string, rawUrl: string) => {
    const existing = activeWall.tiles.find((t) => t.id === tileId);
    const parsed = parseStreamInput(rawUrl, {
      muted: existing?.muted ?? state.defaults.defaultMuteOnAdd,
      customTemplates: state.defaults.customTemplates,
    });
    if (!parsed.isValid) {
      notify(parsed.error || 'Invalid stream link.', 'error');
      return;
    }
    mutateActiveWall((wall) => ({
      ...wall,
      tiles: wall.tiles.map((t) =>
        t.id === tileId
          ? {
              ...t,
              rawSource: parsed.rawSource,
              originalUrl: parsed.originalUrl,
              playerUrl: parsed.playerUrl,
              playbackType: parsed.playbackType,
              sourceLabel: parsed.sourceLabel,
            }
          : t
      ),
    }));
    notify('Stream URL updated.', 'success');
  };

  const handleSaveEditModal = (
    tileId: string,
    rawStreamUrl: string,
    patch: Partial<StreamTileType>
  ) => {
    const existing = activeWall.tiles.find((t) => t.id === tileId);
    if (!existing) return;

    if (existing.playbackType === 'local' && (!rawStreamUrl || rawStreamUrl === existing.rawSource)) {
      handleUpdateTile(tileId, patch);
      notify('Tile updated.', 'success');
      return;
    }

    const parsed = parseStreamInput(rawStreamUrl, {
      muted: existing.muted,
      customTemplates: state.defaults.customTemplates,
      originalUrlOverride: patch.originalUrl,
    });
    if (!parsed.isValid) {
      notify(parsed.error || 'Invalid stream URL.', 'error');
      return;
    }
    mutateActiveWall((wall) => ({
      ...wall,
      tiles: wall.tiles.map((t) =>
        t.id === tileId
          ? {
              ...t,
              ...patch,
              rawSource: parsed.rawSource,
              playerUrl: parsed.playerUrl,
              playbackType: parsed.playbackType,
              sourceLabel: parsed.sourceLabel,
              originalUrl: patch.originalUrl || parsed.originalUrl,
            }
          : t
      ),
    }));
    notify('Tile updated.', 'success');
  };

  const handleRemoveTile = (tileId: string) => {
    if (localObjectUrls[tileId]) {
      URL.revokeObjectURL(localObjectUrls[tileId]);
      setLocalObjectUrls((prev) => {
        const copy = { ...prev };
        delete copy[tileId];
        return copy;
      });
    }
    if (soloTileId === tileId) setSoloTileId(null);
    mutateActiveWall((wall) => ({
      ...wall,
      tiles: wall.tiles.filter((t) => t.id !== tileId),
      focusedTileId: wall.focusedTileId === tileId ? null : wall.focusedTileId,
    }));
  };

  // Drag & drop slot swapping OR dropping links/files onto an existing tile
  const handleTileDragStart = (e: React.DragEvent<HTMLDivElement>, tileId: string) => {
    setDraggedTileId(tileId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('application/x-streamwall-tile', tileId);
  };

  const handleTileDragOver = (e: React.DragEvent<HTMLDivElement>, tileId: string) => {
    e.preventDefault();
    if (tileId !== draggedTileId) {
      setDragOverTileId(tileId);
    }
  };

  const handleTileDrop = (e: React.DragEvent<HTMLDivElement>, targetTileId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDragOverTileId(null);

    const sourceTileId =
      e.dataTransfer.getData('application/x-streamwall-tile') || draggedTileId;
    if (sourceTileId && sourceTileId !== targetTileId) {
      mutateActiveWall((wall) => {
        const next = [...wall.tiles];
        const aIdx = next.findIndex((t) => t.id === sourceTileId);
        const bIdx = next.findIndex((t) => t.id === targetTileId);
        if (aIdx === -1 || bIdx === -1) return wall;
        const temp = next[aIdx];
        next[aIdx] = next[bIdx];
        next[bIdx] = temp;
        return { ...wall, tiles: next };
      });
      setDraggedTileId(null);
      return;
    }

    // Drop local video file directly onto existing tile to replace it
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = Array.from(e.dataTransfer.files).find(
        (f) => f.type.startsWith('video/') || /\.(mp4|webm|ogg|mov|m4v)$/i.test(f.name)
      );
      if (file) {
        handleAttachLocalFileToTile(targetTileId, file);
      }
      setDraggedTileId(null);
      return;
    }

    // Drop external link directly onto tile to replace URL
    const droppedLink =
      e.dataTransfer.getData('text/uri-list') || e.dataTransfer.getData('text/plain');
    if (droppedLink && droppedLink.trim()) {
      handleQuickSwapUrl(targetTileId, droppedLink.trim());
    }
    setDraggedTileId(null);
  };

  // Wall CRUD & Defaults actions
  const handleSelectWall = (wallId: string) => {
    const target = state.walls.find((w) => w.id === wallId);
    if (!target) return;
    setActiveWorkspace(target.workspace);
    setActiveWallId(target.id);
    setSoloTileId(null);
    setActiveGroupFilter('ALL');
    setWorkspaceBlur(state.defaults.defaultBlurByWorkspace[target.workspace]);
    setState((prev) => ({
      ...prev,
      defaults: {
        ...prev.defaults,
        lastWorkspace: target.workspace,
        activeWallIdByWorkspace: {
          ...prev.defaults.activeWallIdByWorkspace,
          [target.workspace]: target.id,
        },
      },
    }));
    setDrawerOpen(false);
    notify(`Switched to "${target.name}".`);
  };

  const handleCreateWall = (
    workspace: WorkspaceMode,
    name: string,
    duplicateFromActive = false
  ) => {
    const sourceTiles =
      duplicateFromActive && activeWall.workspace === workspace
        ? activeWall.tiles.map((t) => ({ ...t, id: createId('tile') }))
        : [];
    const newWall: WallSnapshot = {
      id: createId('wall'),
      name,
      workspace,
      tiles: sourceTiles,
      layout: duplicateFromActive
        ? activeWall.layout
        : state.defaults.defaultLayoutByWorkspace[workspace],
      focusedTileId: null,
      isDefaultForWorkspace: false,
      updatedAt: Date.now(),
    };
    setState((prev) => ({
      ...prev,
      walls: [...prev.walls, newWall],
      defaults: {
        ...prev.defaults,
        activeWallIdByWorkspace: {
          ...prev.defaults.activeWallIdByWorkspace,
          [workspace]: newWall.id,
        },
      },
    }));
    setActiveWorkspace(workspace);
    setActiveWallId(newWall.id);
    notify(`Saved wall "${name}".`, 'success');
  };

  const handleSaveSnapshotPopover = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = saveWallName.trim();
    if (!trimmed) {
      // Just confirm current auto-save and optionally pin default
      if (saveAsDefault) {
        handlePinDefaultWall(activeWall.id);
      } else {
        notify(`Saved "${activeWall.name}".`, 'success');
      }
      setSavePopoverOpen(false);
      return;
    }

    const newWall: WallSnapshot = {
      id: createId('wall'),
      name: trimmed,
      workspace: activeWorkspace,
      tiles: activeWall.tiles.map((t) => ({ ...t, id: createId('tile') })),
      layout: activeWall.layout,
      focusedTileId: activeWall.focusedTileId,
      isDefaultForWorkspace: saveAsDefault,
      updatedAt: Date.now(),
    };

    setState((prev) => ({
      ...prev,
      walls: [
        ...prev.walls.map((w) =>
          saveAsDefault && w.workspace === activeWorkspace
            ? { ...w, isDefaultForWorkspace: false }
            : w
        ),
        newWall,
      ],
      defaults: {
        ...prev.defaults,
        activeWallIdByWorkspace: {
          ...prev.defaults.activeWallIdByWorkspace,
          [activeWorkspace]: newWall.id,
        },
      },
    }));

    setActiveWallId(newWall.id);
    setSaveWallName('');
    setSaveAsDefault(false);
    setSavePopoverOpen(false);
    notify(
      saveAsDefault
        ? `Saved "${newWall.name}" and pinned as default.`
        : `Saved snapshot "${newWall.name}".`,
      'success'
    );
  };

  const handleRenameWall = (wallId: string, name: string) => {
    mutateWallById(wallId, (w) => ({ ...w, name }));
    notify(`Renamed wall to "${name}".`, 'success');
  };

  const handleDeleteWall = (wallId: string) => {
    const target = state.walls.find((w) => w.id === wallId);
    if (!target) return;
    const sameWs = state.walls.filter((w) => w.workspace === target.workspace);
    if (sameWs.length <= 1) return;
    const nextFallback = sameWs.find((w) => w.id !== wallId)!;
    setState((prev) => {
      const remaining = prev.walls
        .filter((w) => w.id !== wallId)
        .map((w) =>
          target.isDefaultForWorkspace && w.id === nextFallback.id
            ? { ...w, isDefaultForWorkspace: true }
            : w
        );
      return {
        ...prev,
        walls: remaining,
        defaults: {
          ...prev.defaults,
          activeWallIdByWorkspace: {
            ...prev.defaults.activeWallIdByWorkspace,
            [target.workspace]:
              activeWallId === wallId
                ? nextFallback.id
                : prev.defaults.activeWallIdByWorkspace[target.workspace],
          },
        },
      };
    });
    if (activeWallId === wallId) {
      setActiveWallId(nextFallback.id);
    }
    notify(`Deleted "${target.name}".`);
  };

  const handlePinDefaultWall = (wallId: string) => {
    const target = state.walls.find((w) => w.id === wallId);
    if (!target) return;
    setState((prev) => ({
      ...prev,
      walls: prev.walls.map((w) =>
        w.workspace === target.workspace
          ? { ...w, isDefaultForWorkspace: w.id === wallId }
          : w
      ),
    }));
    notify(`"${target.name}" pinned as startup default.`, 'success');
  };

  const handleUpdateDefaults = (patch: Partial<AppDefaults>) => {
    setState((prev) => ({
      ...prev,
      defaults: { ...prev.defaults, ...patch },
    }));
  };

  const handleResetDefaults = () => {
    setState((prev) => ({
      ...prev,
      defaults: {
        ...DEFAULT_PREFERENCES,
        activeWallIdByWorkspace: prev.defaults.activeWallIdByWorkspace,
        lastWorkspace: prev.defaults.lastWorkspace,
      },
    }));
    notify('Defaults reset (saved walls kept intact).', 'success');
  };

  const handleClearAllWalls = () => {
    const freshWalls = createStarterWalls();
    setState((prev) => ({
      ...prev,
      walls: freshWalls,
      defaults: {
        ...prev.defaults,
        activeWallIdByWorkspace: {
          sfw: 'wall_sfw_default',
          private: 'wall_private_default',
          direct: 'wall_direct_default',
        },
      },
    }));
    setActiveWallId(`wall_${activeWorkspace}_default`);
    setSoloTileId(null);
    notify('Cleared all saved walls.');
  };

  const handleExportJson = () => {
    try {
      const blob = new Blob([JSON.stringify(state, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `streamwall-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      notify('Exported JSON backup.', 'success');
    } catch {
      notify('Export failed.', 'error');
    }
  };

  const handleImportJson = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const validated = validateImportedState(parsed);
      if (!validated) {
        notify('Invalid StreamWall backup JSON.', 'error');
        return;
      }
      setState(validated);
      const ws = resolveInitialWorkspace(validated);
      setActiveWorkspace(ws);
      setActiveWallId(resolveInitialWallId(validated, ws));
      setWorkspaceBlur(validated.defaults.defaultBlurByWorkspace[ws]);
      notify('Imported walls and defaults.', 'success');
    } catch {
      notify('Could not parse JSON file.', 'error');
    }
  };

  const handleToggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleLoadSfwSamples = () => {
    handleAddBatch(
      SFW_SAMPLE_PRESETS.map((p) => p.url),
      { workspace: 'sfw' }
    );
  };

  // Group filter extraction
  const groupLabels = useMemo(() => {
    const set = new Set<string>();
    activeWall.tiles.forEach((t) => {
      if (t.groupLabel) set.add(t.groupLabel);
    });
    return Array.from(set);
  }, [activeWall.tiles]);

  const visibleTiles = useMemo(() => {
    if (activeGroupFilter === 'ALL') return activeWall.tiles;
    return activeWall.tiles.filter((t) => t.groupLabel === activeGroupFilter);
  }, [activeWall.tiles, activeGroupFilter]);

  // Grid math for dynamic gap-free layouts
  const effectiveLayout = activeWall.layout;
  const focusedTile =
    effectiveLayout === 'focus'
      ? visibleTiles.find((t) => t.id === activeWall.focusedTileId) || visibleTiles[0] || null
      : null;

  const secondaryTiles = focusedTile
    ? visibleTiles.filter((t) => t.id !== focusedTile.id)
    : [];

  const getAutoGridClass = (count: number): string => {
    if (count <= 1) return 'grid-cols-1';
    if (count === 2) return 'grid-cols-1 md:grid-cols-2';
    if (count <= 4) return 'grid-cols-1 md:grid-cols-2';
    if (count <= 6) return 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3';
    if (count <= 9) return 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3';
    return 'grid-cols-1 md:grid-cols-2 lg:grid-cols-4';
  };

  const gridColsClass = (() => {
    if (effectiveLayout === 'cinema') return 'grid-cols-1';
    if (effectiveLayout === 'grid-2') return 'grid-cols-1 md:grid-cols-2';
    if (effectiveLayout === 'grid-3') return 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3';
    if (effectiveLayout === 'grid-4') return 'grid-cols-1 md:grid-cols-2 lg:grid-cols-4';
    return getAutoGridClass(Math.max(visibleTiles.length, 4));
  })();

  const minSlots = (() => {
    if (effectiveLayout === 'cinema') return Math.max(visibleTiles.length, 1);
    if (effectiveLayout === 'grid-2') return 4;
    if (effectiveLayout === 'grid-3') return 6;
    if (effectiveLayout === 'grid-4') return 8;
    if (visibleTiles.length === 0) return 4;
    return 0;
  })();

  const emptySlotCount =
    activeGroupFilter === 'ALL' ? Math.max(0, minSlots - visibleTiles.length) : 0;

  const showPrivateGate =
    activeWorkspace === 'private' &&
    state.defaults.privateEntryConfirm &&
    !privateConfirmed;

  // Render Panic Cover (unmounts all video/iframe streams completely!)
  if (panicActive) {
    return (
      <PanicCover
        hotkey={state.defaults.panicHotkey}
        onRestore={() => setPanicActive(false)}
      />
    );
  }

  return (
    <div
      className="flex flex-col h-screen w-screen overflow-hidden bg-[#0B0D10] text-[#F1F5F9]"
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setIsGridFileDrag(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsGridFileDrag(false);
      }}
      onDrop={(e) => {
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          e.preventDefault();
          setIsGridFileDrag(false);
          handleAddLocalFiles(Array.from(e.dataTransfer.files), activeWorkspace);
        }
      }}
    >
      {/* Hidden global local file input */}
      <input
        ref={gridFileInputRef}
        type="file"
        accept="video/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = e.target.files ? Array.from(e.target.files) : [];
          if (files.length > 0) handleAddLocalFiles(files, activeWorkspace);
          e.target.value = '';
        }}
      />

      {/* Top Bar Contract: exactly 3 zones (Wordmark — 4 concise links — 1 primary CTA) */}
      {!chromeHidden && (
        <header className="flex items-center justify-between gap-8 px-5 h-14 border-b border-[#242B36] bg-[#13171D] shrink-0">
          {/* Zone 1: single text wordmark */}
          <button
            type="button"
            onClick={() => handleSwitchWorkspace('sfw')}
            className="font-display text-lg font-bold tracking-tight text-[#F1F5F9] whitespace-nowrap shrink-0 cursor-pointer"
          >
            StreamWall
          </button>

          {/* Zone 2: 4 clean single-line navigation links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {(['sfw', 'private', 'direct'] as WorkspaceMode[]).map((ws) => (
              <button
                key={ws}
                type="button"
                onClick={() => handleSwitchWorkspace(ws)}
                className={[
                  'py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                  activeWorkspace === ws
                    ? 'border-[#E87D2F] text-[#F1F5F9]'
                    : 'border-transparent text-[#94A3B8] hover:text-[#F1F5F9]',
                ].join(' ')}
              >
                {workspaceLabel(ws)}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setDrawerInitialTab('walls');
                setDrawerOpen(true);
              }}
              className="py-1 border-b-2 border-transparent text-[#94A3B8] hover:text-[#F1F5F9] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Walls
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <button
            type="button"
            onClick={() => {
              setEditingTile(null);
              setAddModalOpen(true);
            }}
            className="px-4 py-2 text-xs font-semibold rounded-md bg-[#E87D2F] text-[#0B0D10] hover:bg-[#F28D42] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Add Stream
          </button>
        </header>
      )}

      {/* Workspace Toolbar (Quick-add bar, Layout presets, Save Wall, Audio, Blur, Panic, Hide Chrome) */}
      {!chromeHidden && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 border-b border-[#242B36] bg-[#0B0D10] shrink-0">
          {/* Left: Inline Quick-Add + Mobile workspace switch */}
          <div className="flex items-center gap-2 flex-1 min-w-[220px] max-w-xl">
            <select
              aria-label="Workspace"
              value={activeWorkspace}
              onChange={(e) => handleSwitchWorkspace(e.target.value as WorkspaceMode)}
              className="md:hidden px-2 py-1.5 text-xs rounded-md bg-[#13171D] border border-[#242B36] text-[#F1F5F9] focus:outline-none"
            >
              <option value="sfw">SFW Live</option>
              <option value="private">Private</option>
              <option value="direct">Direct</option>
            </select>

            <form
              onSubmit={handleQuickAddSubmit}
              className="flex items-center flex-1 min-w-0 rounded-md bg-[#13171D] border border-[#242B36] focus-within:border-[#E87D2F] transition-colors"
            >
              <input
                type="text"
                value={quickInput}
                onChange={(e) => setQuickInput(e.target.value)}
                placeholder={
                  activeWorkspace === 'direct'
                    ? 'Paste .m3u8, .mp4, or drop video files…'
                    : 'Paste any link, HLS, or <iframe> and press Enter…'
                }
                className="flex-1 min-w-0 px-3 py-1.5 text-xs bg-transparent text-[#F1F5F9] placeholder-[#64748B] focus:outline-none"
              />
              {activeWorkspace === 'direct' && (
                <button
                  type="button"
                  onClick={() => gridFileInputRef.current?.click()}
                  title="Browse local video files"
                  className="p-1.5 text-[#94A3B8] hover:text-[#F1F5F9] transition-colors shrink-0 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="submit"
                title="Add to wall"
                className="px-2.5 py-1.5 text-[#94A3B8] hover:text-[#E87D2F] transition-colors shrink-0 cursor-pointer"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </form>

            {/* Optional group filter chips when tiles have groupLabel */}
            {groupLabels.length > 0 && (
              <div className="hidden xl:flex items-center gap-1 ml-1">
                <button
                  type="button"
                  onClick={() => setActiveGroupFilter('ALL')}
                  className={[
                    'px-2 py-1 text-[11px] rounded transition-colors cursor-pointer whitespace-nowrap',
                    activeGroupFilter === 'ALL'
                      ? 'bg-[#181D25] text-[#F1F5F9]'
                      : 'text-[#64748B] hover:text-[#CBD5E1]',
                  ].join(' ')}
                >
                  All
                </button>
                {groupLabels.map((lbl) => (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => setActiveGroupFilter(lbl)}
                    className={[
                      'px-2 py-1 text-[11px] rounded transition-colors cursor-pointer whitespace-nowrap',
                      activeGroupFilter === lbl
                        ? 'bg-[#181D25] text-[#E87D2F]'
                        : 'text-[#64748B] hover:text-[#CBD5E1]',
                    ].join(' ')}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Layout presets & global controls */}
          <div className="flex items-center gap-1.5 overflow-x-auto max-w-full">
            <div className="flex items-center p-0.5 rounded-md bg-[#13171D] border border-[#242B36]">
              {LAYOUT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    mutateActiveWall((wall) => ({
                      ...wall,
                      layout: opt.id,
                      focusedTileId:
                        opt.id === 'focus'
                          ? wall.focusedTileId || wall.tiles[0]?.id || null
                          : null,
                    }))
                  }
                  className={[
                    'px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                    activeWall.layout === opt.id
                      ? 'bg-[#181D25] text-[#E87D2F]'
                      : 'text-[#94A3B8] hover:text-[#F1F5F9]',
                  ].join(' ')}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Save Wall popover button */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setSavePopoverOpen((v) => !v)}
                title="Save wall snapshot or pin as default"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md bg-[#13171D] border border-[#242B36] text-[#CBD5E1] hover:text-[#F1F5F9] hover:border-[#3A4556] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <BookmarkPlus className="w-3.5 h-3.5" />
                Save
              </button>

              {savePopoverOpen && (
                <form
                  onSubmit={handleSaveSnapshotPopover}
                  className="fixed sm:absolute right-4 sm:right-0 top-28 sm:top-10 z-50 w-72 p-3.5 rounded-lg bg-[#13171D] border border-[#242B36] shadow-2xl space-y-3"
                >
                  <div>
                    <p className="text-xs font-medium text-[#F1F5F9]">Save wall</p>
                    <p className="mt-0.5 text-[11px] text-[#64748B]">
                      Active: {activeWall.name} · {activeWall.tiles.length} streams
                    </p>
                  </div>
                  <input
                    type="text"
                    value={saveWallName}
                    onChange={(e) => setSaveWallName(e.target.value)}
                    placeholder="New snapshot name (optional)"
                    className="w-full px-2.5 py-1.5 text-xs rounded bg-[#0B0D10] border border-[#242B36] text-[#F1F5F9] placeholder-[#64748B] focus:border-[#E87D2F] focus:outline-none"
                  />
                  <label className="flex items-center gap-2 text-xs text-[#94A3B8] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={saveAsDefault}
                      onChange={(e) => setSaveAsDefault(e.target.checked)}
                      className="accent-[#E87D2F] w-3.5 h-3.5 cursor-pointer"
                    />
                    Pin as startup default wall
                  </label>
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setSavePopoverOpen(false);
                        setDrawerInitialTab('defaults');
                        setDrawerOpen(true);
                      }}
                      className="text-[11px] text-[#94A3B8] hover:text-[#E87D2F] transition-colors cursor-pointer"
                    >
                      Defaults…
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSavePopoverOpen(false)}
                        className="px-2.5 py-1 text-xs text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-3 py-1 text-xs font-semibold rounded bg-[#E87D2F] text-[#0B0D10] hover:bg-[#F28D42] cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                  </div>
                </form>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setGlobalMuted((v) => !v);
                setSoloTileId(null);
              }}
              title={globalMuted ? 'Unmute wall' : 'Mute all streams'}
              className={[
                'inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                globalMuted
                  ? 'bg-[#E87D2F]/15 border-[#E87D2F]/60 text-[#E87D2F]'
                  : 'bg-[#13171D] border-[#242B36] text-[#CBD5E1] hover:text-[#F1F5F9]',
              ].join(' ')}
            >
              {globalMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span className="hidden lg:inline">{globalMuted ? 'Muted' : 'Mute All'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setWorkspaceBlur((prev) => !prev);
                // Reset per-tile overrides so the global toggle applies uniformly
                mutateActiveWall((wall) => ({
                  ...wall,
                  tiles: wall.tiles.map((t) => ({ ...t, blurOverride: null })),
                }));
              }}
              title={workspaceBlur ? 'Reveal all tiles' : 'Blur all tiles'}
              className={[
                'inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer',
                workspaceBlur
                  ? 'bg-[#E87D2F]/15 border-[#E87D2F]/60 text-[#E87D2F]'
                  : 'bg-[#13171D] border-[#242B36] text-[#CBD5E1] hover:text-[#F1F5F9]',
              ].join(' ')}
            >
              {workspaceBlur ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span className="hidden lg:inline">Blur</span>
            </button>

            <button
              type="button"
              onClick={() => setPanicActive(true)}
              title={`Panic hide (${formatHotkeyDisplay(state.defaults.panicHotkey)})`}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-md bg-[#13171D] border border-[#242B36] text-[#CBD5E1] hover:border-[#DC2626]/60 hover:text-[#F87171] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Hide</span>
            </button>

            <button
              type="button"
              onClick={() => setChromeHidden(true)}
              title="Hide top bar for edge-to-edge viewing"
              className="p-1.5 rounded-md bg-[#13171D] border border-[#242B36] text-[#94A3B8] hover:text-[#F1F5F9] transition-colors shrink-0 cursor-pointer"
            >
              <PanelTopClose className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={handleToggleFullscreen}
              title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              className="p-1.5 rounded-md bg-[#13171D] border border-[#242B36] text-[#94A3B8] hover:text-[#F1F5F9] transition-colors shrink-0 cursor-pointer"
            >
              {isFullscreen ? (
                <Minimize className="w-3.5 h-3.5" />
              ) : (
                <Maximize className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>
      )}

      {/* Subtle floating reveal button when chrome is hidden */}
      {chromeHidden && (
        <div className="fixed top-2 right-2 z-40 flex items-center gap-1 opacity-25 hover:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={() => setPanicActive(true)}
            title={`Panic hide (${formatHotkeyDisplay(state.defaults.panicHotkey)})`}
            className="p-1.5 rounded-md bg-[#13171D]/90 border border-[#242B36] text-[#F1F5F9] cursor-pointer"
          >
            <ShieldAlert className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setChromeHidden(false)}
            title="Show toolbar"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-md bg-[#13171D]/90 border border-[#242B36] text-[#F1F5F9] cursor-pointer"
          >
            <PanelTopOpen className="w-3.5 h-3.5" />
            Show Bar
          </button>
        </div>
      )}

      {/* Main dynamic multi-stream grid canvas */}
      <main className="relative flex-1 min-h-0 overflow-auto p-3">
        {/* Full-canvas file drop overlay */}
        {isGridFileDrag && (
          <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-[#0B0D10]/80 border-2 border-dashed border-[#E87D2F]">
            <div className="text-center">
              <Upload className="w-7 h-7 text-[#E87D2F] mx-auto" />
              <p className="mt-2 text-sm font-medium text-[#F1F5F9]">
                Drop video files to add them to {activeWall.name}
              </p>
            </div>
          </div>
        )}

        {showPrivateGate ? (
          <div className="flex items-center justify-center h-full">
            <div className="max-w-md w-full rounded-xl bg-[#13171D] border border-[#242B36] p-7 text-center">
              <h1 className="font-display text-xl font-semibold text-[#F1F5F9]">
                Private Streams
              </h1>
              <p className="mt-2 text-sm text-[#94A3B8] leading-relaxed">
                This local workspace keeps your own pasted links, embeds, and HLS feeds separate with blur enabled by default. Nothing leaves your browser.
              </p>
              <div className="mt-6 flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => handleSwitchWorkspace('sfw')}
                  className="px-4 py-2 text-xs font-medium rounded-md text-[#CBD5E1] hover:text-[#F1F5F9] hover:bg-[#181D25] transition-colors cursor-pointer"
                >
                  Back to SFW Live
                </button>
                <button
                  type="button"
                  onClick={() => setPrivateConfirmed(true)}
                  className="px-4 py-2 text-xs font-semibold rounded-md bg-[#E87D2F] text-[#0B0D10] hover:bg-[#F28D42] transition-colors cursor-pointer"
                >
                  Continue
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col h-full min-h-0 gap-3">
            {/* Compact quiet status / empty helper strip */}
            {visibleTiles.length === 0 && !chromeHidden && (
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-[#13171D] border border-[#242B36]">
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#94A3B8]">
                  <span className="font-medium text-[#F1F5F9]">{activeWall.name}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {activeWorkspace === 'sfw'
                      ? 'Paste YouTube, Twitch, or Kick links into any slot or press Ctrl+V.'
                      : activeWorkspace === 'private'
                        ? 'Bring-your-own links, embeds, or HLS feeds. Stored privately on this device.'
                        : 'Paste .m3u8 / .mp4 links or drop local video files directly onto the grid.'}
                  </span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  {activeWorkspace === 'sfw' && (
                    <button
                      type="button"
                      onClick={handleLoadSfwSamples}
                      className="text-xs font-medium text-[#E87D2F] hover:text-[#F28D42] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Load 4 sample live streams
                    </button>
                  )}
                  {activeWorkspace === 'private' && (
                    <button
                      type="button"
                      onClick={() => {
                        setDrawerInitialTab('connect');
                        setDrawerOpen(true);
                      }}
                      className="text-xs font-medium text-[#E87D2F] hover:text-[#F28D42] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Get bookmarklet
                    </button>
                  )}
                  {activeWorkspace === 'direct' && (
                    <button
                      type="button"
                      onClick={() => gridFileInputRef.current?.click()}
                      className="text-xs font-medium text-[#E87D2F] hover:text-[#F28D42] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Browse local files
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Focus (1 + N) layout */}
            {effectiveLayout === 'focus' && focusedTile ? (
              <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_280px] xl:grid-cols-[1fr_320px] gap-3">
                <div className="min-h-[300px] lg:min-h-0 h-full">
                  <StreamTile
                    tile={focusedTile}
                    slotIndex={activeWall.tiles.findIndex((t) => t.id === focusedTile.id)}
                    isFocused
                    isSolo={soloTileId === focusedTile.id}
                    effectiveMuted={
                      globalMuted || (soloTileId !== null ? soloTileId !== focusedTile.id : focusedTile.muted)
                    }
                    effectiveBlurred={focusedTile.blurOverride ?? workspaceBlur}
                    localObjectUrl={localObjectUrls[focusedTile.id]}
                    isDragging={draggedTileId === focusedTile.id}
                    isDragOver={dragOverTileId === focusedTile.id}
                    isAnyDragging={draggedTileId !== null}
                    onDragStart={handleTileDragStart}
                    onDragEnd={() => {
                      setDraggedTileId(null);
                      setDragOverTileId(null);
                    }}
                    onDragOver={handleTileDragOver}
                    onDragLeave={(id) => {
                      if (dragOverTileId === id) setDragOverTileId(null);
                    }}
                    onDrop={handleTileDrop}
                    onToggleFocus={handleToggleFocus}
                    onToggleMute={handleToggleMute}
                    onToggleSolo={handleToggleSolo}
                    onToggleBlur={handleToggleTileBlur}
                    onUpdateTile={handleUpdateTile}
                    onQuickSwapUrl={handleQuickSwapUrl}
                    onEdit={(tile) => {
                      setEditingTile(tile);
                      setAddModalOpen(true);
                    }}
                    onRemove={handleRemoveTile}
                    onAttachLocalFile={handleAttachLocalFileToTile}
                  />
                </div>
                <div className="flex flex-row lg:flex-col gap-3 overflow-x-auto lg:overflow-y-auto lg:min-h-0">
                  {secondaryTiles.map((tile) => (
                    <div
                      key={tile.id}
                      className="shrink-0 w-64 lg:w-full aspect-video"
                    >
                      <StreamTile
                        tile={tile}
                        slotIndex={activeWall.tiles.findIndex((t) => t.id === tile.id)}
                        isFocused={false}
                        isSolo={soloTileId === tile.id}
                        effectiveMuted={
                          globalMuted || (soloTileId !== null ? soloTileId !== tile.id : tile.muted)
                        }
                        effectiveBlurred={tile.blurOverride ?? workspaceBlur}
                        localObjectUrl={localObjectUrls[tile.id]}
                        isDragging={draggedTileId === tile.id}
                        isDragOver={dragOverTileId === tile.id}
                        isAnyDragging={draggedTileId !== null}
                        onDragStart={handleTileDragStart}
                        onDragEnd={() => {
                          setDraggedTileId(null);
                          setDragOverTileId(null);
                        }}
                        onDragOver={handleTileDragOver}
                        onDragLeave={(id) => {
                          if (dragOverTileId === id) setDragOverTileId(null);
                        }}
                        onDrop={handleTileDrop}
                        onToggleFocus={handleToggleFocus}
                        onToggleMute={handleToggleMute}
                        onToggleSolo={handleToggleSolo}
                        onToggleBlur={handleToggleTileBlur}
                        onUpdateTile={handleUpdateTile}
                        onQuickSwapUrl={handleQuickSwapUrl}
                        onEdit={(t) => {
                          setEditingTile(t);
                          setAddModalOpen(true);
                        }}
                        onRemove={handleRemoveTile}
                        onAttachLocalFile={handleAttachLocalFileToTile}
                      />
                    </div>
                  ))}
                  <div className="shrink-0 w-64 lg:w-full aspect-video">
                    <EmptySlotTile
                      slotIndex={activeWall.tiles.length}
                      workspace={activeWorkspace}
                      onAddInput={(raw) =>
                        handleAddBatch(splitBatchInput(raw), { workspace: activeWorkspace })
                      }
                      onDropFiles={(files) => handleAddLocalFiles(files, activeWorkspace)}
                    />
                  </div>
                </div>
              </div>
            ) : (
              /* Standard gap-free responsive grid */
              <div
                className={[
                  'grid flex-1 min-h-0 gap-3 auto-rows-fr',
                  gridColsClass,
                ].join(' ')}
              >
                {visibleTiles.map((tile) => (
                  <div key={tile.id} className="min-h-[180px] h-full">
                    <StreamTile
                      tile={tile}
                      slotIndex={activeWall.tiles.findIndex((t) => t.id === tile.id)}
                      isFocused={false}
                      isSolo={soloTileId === tile.id}
                      effectiveMuted={
                        globalMuted || (soloTileId !== null ? soloTileId !== tile.id : tile.muted)
                      }
                      effectiveBlurred={tile.blurOverride ?? workspaceBlur}
                      localObjectUrl={localObjectUrls[tile.id]}
                      isDragging={draggedTileId === tile.id}
                      isDragOver={dragOverTileId === tile.id}
                      isAnyDragging={draggedTileId !== null}
                      onDragStart={handleTileDragStart}
                      onDragEnd={() => {
                        setDraggedTileId(null);
                        setDragOverTileId(null);
                      }}
                      onDragOver={handleTileDragOver}
                      onDragLeave={(id) => {
                        if (dragOverTileId === id) setDragOverTileId(null);
                      }}
                      onDrop={handleTileDrop}
                      onToggleFocus={handleToggleFocus}
                      onToggleMute={handleToggleMute}
                      onToggleSolo={handleToggleSolo}
                      onToggleBlur={handleToggleTileBlur}
                      onUpdateTile={handleUpdateTile}
                      onQuickSwapUrl={handleQuickSwapUrl}
                      onEdit={(t) => {
                        setEditingTile(t);
                        setAddModalOpen(true);
                      }}
                      onRemove={handleRemoveTile}
                      onAttachLocalFile={handleAttachLocalFileToTile}
                    />
                  </div>
                ))}

                {Array.from({ length: emptySlotCount }).map((_, idx) => (
                  <div key={`empty_${idx}`} className="min-h-[180px] h-full">
                    <EmptySlotTile
                      slotIndex={visibleTiles.length + idx}
                      workspace={activeWorkspace}
                      onAddInput={(raw) =>
                        handleAddBatch(splitBatchInput(raw), { workspace: activeWorkspace })
                      }
                      onDropFiles={(files) => handleAddLocalFiles(files, activeWorkspace)}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Subtle footer metadata line */}
      {!chromeHidden && (
        <footer className="flex items-center justify-between px-5 py-1.5 border-t border-[#242B36] bg-[#0B0D10] text-[11px] text-[#64748B] shrink-0">
          <div className="flex items-center gap-2 font-mono tabular-nums truncate">
            <span className="font-sans text-[#94A3B8]">{activeWall.name}</span>
            <span aria-hidden="true">·</span>
            <span>
              {activeWall.tiles.length} {activeWall.tiles.length === 1 ? 'stream' : 'streams'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-sans">{layoutLabel(activeWall.layout)}</span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setDrawerInitialTab('defaults');
                setDrawerOpen(true);
              }}
              className="hover:text-[#CBD5E1] transition-colors cursor-pointer"
            >
              Defaults
            </button>
            <button
              type="button"
              onClick={() => {
                setDrawerInitialTab('connect');
                setDrawerOpen(true);
              }}
              className="hover:text-[#CBD5E1] transition-colors cursor-pointer"
            >
              Connect &amp; Bookmarklet
            </button>
            <span className="hidden sm:inline font-mono tabular-nums">
              Hide: {formatHotkeyDisplay(state.defaults.panicHotkey)}
            </span>
          </div>
        </footer>
      )}

      {/* Add / Edit / Batch Stream Modal */}
      {addModalOpen && (
        <AddEditStreamModal
          mode={editingTile ? 'edit' : 'add'}
          initialWorkspace={activeWorkspace}
          editingTile={editingTile}
          defaults={state.defaults}
          onClose={() => {
            setAddModalOpen(false);
            setEditingTile(null);
          }}
          onAddBatch={handleAddBatch}
          onSaveEdit={handleSaveEditModal}
          onDropLocalFiles={handleAddLocalFiles}
        />
      )}

      {/* Walls, Defaults & Connect Drawer */}
      {drawerOpen && (
        <WallsDrawer
          initialTab={drawerInitialTab}
          activeWorkspace={activeWorkspace}
          activeWallId={activeWall.id}
          walls={state.walls}
          defaults={state.defaults}
          onClose={() => setDrawerOpen(false)}
          onSelectWall={handleSelectWall}
          onCreateWall={handleCreateWall}
          onRenameWall={handleRenameWall}
          onDeleteWall={handleDeleteWall}
          onPinDefaultWall={handlePinDefaultWall}
          onUpdateDefaults={handleUpdateDefaults}
          onResetDefaults={handleResetDefaults}
          onClearAllWalls={handleClearAllWalls}
          onExportJson={handleExportJson}
          onImportJson={handleImportJson}
          onNotify={notify}
        />
      )}

      {/* Transient toast notifications */}
      {toasts.length > 0 && (
        <div className="fixed bottom-10 right-4 z-[60] flex flex-col items-end gap-2 pointer-events-none">
          {toasts.map((toast) => (
            <div
              key={toast.id}
              className={[
                'px-3.5 py-2 text-xs font-medium rounded-md border shadow-lg',
                toast.tone === 'error'
                  ? 'bg-[#2A1416] border-[#DC2626]/60 text-[#FCA5A5]'
                  : toast.tone === 'success'
                    ? 'bg-[#13171D] border-[#E87D2F]/60 text-[#F1F5F9]'
                    : 'bg-[#13171D] border-[#242B36] text-[#F1F5F9]',
              ].join(' ')}
            >
              {toast.message}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
