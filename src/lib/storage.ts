import { AppDefaults, PersistedState, StreamTile, WallSnapshot, WorkspaceMode } from '../types';
import { createId } from './parser';

const STORAGE_KEY = 'streamwall_state_v1';

export const DEFAULT_PREFERENCES: AppDefaults = {
  startupWorkspace: 'last',
  defaultLayoutByWorkspace: {
    sfw: 'auto',
    private: 'auto',
    direct: 'auto',
  },
  defaultMuteOnAdd: true,
  defaultBlurByWorkspace: {
    sfw: false,
    private: true,
    direct: false,
  },
  defaultLoopDirect: true,
  defaultPlaybackRate: 1,
  hideChromeOnLaunch: false,
  privateEntryConfirm: false,
  panicHotkey: 'Alt+KeyH',
  customTemplates: [],
  activeWallIdByWorkspace: {
    sfw: 'wall_sfw_default',
    private: 'wall_private_default',
    direct: 'wall_direct_default',
  },
  lastWorkspace: 'sfw',
};

export function createStarterWalls(): WallSnapshot[] {
  const now = Date.now();
  return [
    {
      id: 'wall_sfw_default',
      name: 'SFW Main Wall',
      workspace: 'sfw',
      tiles: [],
      layout: 'auto',
      focusedTileId: null,
      isDefaultForWorkspace: true,
      updatedAt: now,
    },
    {
      id: 'wall_private_default',
      name: 'Private Main Wall',
      workspace: 'private',
      tiles: [],
      layout: 'auto',
      focusedTileId: null,
      isDefaultForWorkspace: true,
      updatedAt: now,
    },
    {
      id: 'wall_direct_default',
      name: 'Direct Video Wall',
      workspace: 'direct',
      tiles: [],
      layout: 'auto',
      focusedTileId: null,
      isDefaultForWorkspace: true,
      updatedAt: now,
    },
  ];
}

export function createDefaultState(): PersistedState {
  return {
    version: 1,
    walls: createStarterWalls(),
    defaults: { ...DEFAULT_PREFERENCES },
  };
}

function sanitizeWorkspace(value: unknown): WorkspaceMode {
  if (value === 'sfw' || value === 'private' || value === 'direct') return value;
  return 'sfw';
}

function sanitizeTile(raw: Partial<StreamTile>): StreamTile | null {
  if (!raw || typeof raw !== 'object' || !raw.playerUrl) return null;
  if (
    raw.playbackType !== 'local' &&
    !/^https?:\/\//i.test(String(raw.playerUrl))
  ) {
    return null;
  }
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : createId('tile'),
    title: typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : 'Stream',
    originalUrl: typeof raw.originalUrl === 'string' ? raw.originalUrl : String(raw.playerUrl),
    rawSource: typeof raw.rawSource === 'string' ? raw.rawSource : String(raw.playerUrl),
    playerUrl: String(raw.playerUrl),
    playbackType:
      raw.playbackType === 'youtube' ||
      raw.playbackType === 'twitch' ||
      raw.playbackType === 'kick' ||
      raw.playbackType === 'hls' ||
      raw.playbackType === 'video' ||
      raw.playbackType === 'local' ||
      raw.playbackType === 'embed'
        ? raw.playbackType
        : 'embed',
    sourceLabel: typeof raw.sourceLabel === 'string' ? raw.sourceLabel : 'Stream',
    groupLabel: typeof raw.groupLabel === 'string' && raw.groupLabel.trim() ? raw.groupLabel.trim() : undefined,
    muted: typeof raw.muted === 'boolean' ? raw.muted : true,
    loop: typeof raw.loop === 'boolean' ? raw.loop : true,
    playbackRate:
      typeof raw.playbackRate === 'number' && raw.playbackRate >= 0.25 && raw.playbackRate <= 4
        ? raw.playbackRate
        : 1,
    blurOverride:
      raw.blurOverride === true || raw.blurOverride === false ? raw.blurOverride : null,
    localFileName: typeof raw.localFileName === 'string' ? raw.localFileName : undefined,
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
  };
}

function sanitizeWall(raw: Partial<WallSnapshot>): WallSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const workspace = sanitizeWorkspace(raw.workspace);
  const tiles = Array.isArray(raw.tiles)
    ? raw.tiles.map((t) => sanitizeTile(t)).filter((t): t is StreamTile => Boolean(t))
    : [];
  const layout =
    raw.layout === 'auto' ||
    raw.layout === 'focus' ||
    raw.layout === 'grid-2' ||
    raw.layout === 'grid-3' ||
    raw.layout === 'grid-4' ||
    raw.layout === 'cinema'
      ? raw.layout
      : 'auto';

  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : createId('wall'),
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : 'Untitled Wall',
    workspace,
    tiles,
    layout,
    focusedTileId: typeof raw.focusedTileId === 'string' ? raw.focusedTileId : null,
    isDefaultForWorkspace: Boolean(raw.isDefaultForWorkspace),
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
  };
}

export function validateImportedState(parsed: unknown): PersistedState | null {
  if (!parsed || typeof parsed !== 'object') return null;
  const data = parsed as Partial<PersistedState>;

  const rawWalls = Array.isArray(data.walls)
    ? data.walls.map((w) => sanitizeWall(w)).filter((w): w is WallSnapshot => Boolean(w))
    : [];

  const starterWalls = createStarterWalls();
  const workspaces: WorkspaceMode[] = ['sfw', 'private', 'direct'];
  const ensuredWalls = [...rawWalls];

  for (const ws of workspaces) {
    if (!ensuredWalls.some((w) => w.workspace === ws)) {
      const starter = starterWalls.find((w) => w.workspace === ws);
      if (starter) ensuredWalls.push(starter);
    }
  }

  const incomingDefaults = (data.defaults ?? {}) as Partial<AppDefaults>;
  const defaults: AppDefaults = {
    startupWorkspace:
      incomingDefaults.startupWorkspace === 'sfw' ||
      incomingDefaults.startupWorkspace === 'private' ||
      incomingDefaults.startupWorkspace === 'direct' ||
      incomingDefaults.startupWorkspace === 'last'
        ? incomingDefaults.startupWorkspace
        : DEFAULT_PREFERENCES.startupWorkspace,
    defaultLayoutByWorkspace: {
      sfw: incomingDefaults.defaultLayoutByWorkspace?.sfw ?? 'auto',
      private: incomingDefaults.defaultLayoutByWorkspace?.private ?? 'auto',
      direct: incomingDefaults.defaultLayoutByWorkspace?.direct ?? 'auto',
    },
    defaultMuteOnAdd:
      typeof incomingDefaults.defaultMuteOnAdd === 'boolean'
        ? incomingDefaults.defaultMuteOnAdd
        : DEFAULT_PREFERENCES.defaultMuteOnAdd,
    defaultBlurByWorkspace: {
      sfw: incomingDefaults.defaultBlurByWorkspace?.sfw ?? false,
      private: incomingDefaults.defaultBlurByWorkspace?.private ?? true,
      direct: incomingDefaults.defaultBlurByWorkspace?.direct ?? false,
    },
    defaultLoopDirect:
      typeof incomingDefaults.defaultLoopDirect === 'boolean'
        ? incomingDefaults.defaultLoopDirect
        : DEFAULT_PREFERENCES.defaultLoopDirect,
    defaultPlaybackRate:
      typeof incomingDefaults.defaultPlaybackRate === 'number'
        ? incomingDefaults.defaultPlaybackRate
        : DEFAULT_PREFERENCES.defaultPlaybackRate,
    hideChromeOnLaunch:
      typeof incomingDefaults.hideChromeOnLaunch === 'boolean'
        ? incomingDefaults.hideChromeOnLaunch
        : DEFAULT_PREFERENCES.hideChromeOnLaunch,
    privateEntryConfirm:
      typeof incomingDefaults.privateEntryConfirm === 'boolean'
        ? incomingDefaults.privateEntryConfirm
        : DEFAULT_PREFERENCES.privateEntryConfirm,
    panicHotkey:
      typeof incomingDefaults.panicHotkey === 'string' && incomingDefaults.panicHotkey
        ? incomingDefaults.panicHotkey
        : DEFAULT_PREFERENCES.panicHotkey,
    customTemplates: Array.isArray(incomingDefaults.customTemplates)
      ? incomingDefaults.customTemplates.filter(
          (t) =>
            t &&
            typeof t.label === 'string' &&
            typeof t.domainMatch === 'string' &&
            typeof t.embedTemplate === 'string'
        )
      : [],
    activeWallIdByWorkspace: {
      sfw:
        incomingDefaults.activeWallIdByWorkspace?.sfw ||
        ensuredWalls.find((w) => w.workspace === 'sfw')?.id ||
        'wall_sfw_default',
      private:
        incomingDefaults.activeWallIdByWorkspace?.private ||
        ensuredWalls.find((w) => w.workspace === 'private')?.id ||
        'wall_private_default',
      direct:
        incomingDefaults.activeWallIdByWorkspace?.direct ||
        ensuredWalls.find((w) => w.workspace === 'direct')?.id ||
        'wall_direct_default',
    },
    lastWorkspace: sanitizeWorkspace(incomingDefaults.lastWorkspace),
  };

  // Ensure active wall IDs exist
  for (const ws of workspaces) {
    const exists = ensuredWalls.some(
      (w) => w.id === defaults.activeWallIdByWorkspace[ws] && w.workspace === ws
    );
    if (!exists) {
      const fallback =
        ensuredWalls.find((w) => w.workspace === ws && w.isDefaultForWorkspace) ||
        ensuredWalls.find((w) => w.workspace === ws);
      if (fallback) {
        defaults.activeWallIdByWorkspace[ws] = fallback.id;
      }
    }
  }

  return {
    version: 1,
    walls: ensuredWalls,
    defaults,
  };
}

export function loadPersistedState(): PersistedState {
  if (typeof window === 'undefined') return createDefaultState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw);
    return validateImportedState(parsed) ?? createDefaultState();
  } catch {
    return createDefaultState();
  }
}

export function savePersistedState(state: PersistedState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function resolveInitialWorkspace(state: PersistedState): WorkspaceMode {
  const pref = state.defaults.startupWorkspace;
  if (pref === 'last') return state.defaults.lastWorkspace;
  return pref;
}

export function resolveInitialWallId(state: PersistedState, workspace: WorkspaceMode): string {
  const pinned = state.walls.find((w) => w.workspace === workspace && w.isDefaultForWorkspace);
  if (pinned) return pinned.id;
  const activeId = state.defaults.activeWallIdByWorkspace[workspace];
  const active = state.walls.find((w) => w.id === activeId && w.workspace === workspace);
  if (active) return active.id;
  const anyWall = state.walls.find((w) => w.workspace === workspace);
  return anyWall?.id ?? `wall_${workspace}_default`;
}
