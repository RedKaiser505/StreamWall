export type WorkspaceMode = 'sfw' | 'private' | 'direct';

export type LayoutMode = 'auto' | 'focus' | 'grid-2' | 'grid-3' | 'grid-4' | 'cinema';

export type PlaybackType =
  | 'youtube'
  | 'twitch'
  | 'kick'
  | 'hls'
  | 'video'
  | 'local'
  | 'embed';

export interface CustomUrlTemplate {
  id: string;
  label: string;
  domainMatch: string;
  embedTemplate: string; // e.g., https://example.com/embed/{id}
}

export interface StreamTile {
  id: string;
  title: string;
  originalUrl: string;
  rawSource: string;
  playerUrl: string;
  playbackType: PlaybackType;
  sourceLabel: string;
  groupLabel?: string;
  muted: boolean;
  loop: boolean;
  playbackRate: number;
  blurOverride?: boolean | null; // null/undefined = follow workspace default
  localFileName?: string;
  createdAt: number;
}

export interface WallSnapshot {
  id: string;
  name: string;
  workspace: WorkspaceMode;
  tiles: StreamTile[];
  layout: LayoutMode;
  focusedTileId: string | null;
  isDefaultForWorkspace: boolean;
  updatedAt: number;
}

export interface AppDefaults {
  startupWorkspace: WorkspaceMode | 'last';
  defaultLayoutByWorkspace: Record<WorkspaceMode, LayoutMode>;
  defaultMuteOnAdd: boolean;
  defaultBlurByWorkspace: Record<WorkspaceMode, boolean>;
  defaultLoopDirect: boolean;
  defaultPlaybackRate: number;
  hideChromeOnLaunch: boolean;
  privateEntryConfirm: boolean;
  panicHotkey: string; // e.g. 'Alt+KeyH'
  customTemplates: CustomUrlTemplate[];
  activeWallIdByWorkspace: Record<WorkspaceMode, string>;
  lastWorkspace: WorkspaceMode;
}

export interface PersistedState {
  version: number;
  walls: WallSnapshot[];
  defaults: AppDefaults;
}

export interface ParsedStreamResult {
  title: string;
  originalUrl: string;
  rawSource: string;
  playerUrl: string;
  playbackType: PlaybackType;
  sourceLabel: string;
  suggestedWorkspace?: WorkspaceMode;
  isValid: boolean;
  error?: string;
}

export interface ToastMessage {
  id: string;
  message: string;
  tone: 'neutral' | 'success' | 'error';
}
