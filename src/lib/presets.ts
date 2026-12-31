import { WorkspaceMode } from '../types';

export interface SfwSamplePreset {
  title: string;
  url: string;
  category: string;
}

export const SFW_SAMPLE_PRESETS: SfwSamplePreset[] = [
  {
    title: 'Lofi Girl Radio',
    url: 'https://www.youtube.com/watch?v=jfKfPfyJRdk',
    category: 'YouTube Live',
  },
  {
    title: 'NASA Live Earth',
    url: 'https://www.youtube.com/watch?v=xRPjKQtRXR8',
    category: 'YouTube Live',
  },
  {
    title: 'Monterey Bay Kelp',
    url: 'https://www.youtube.com/watch?v=w3L_uT6G_3c',
    category: 'YouTube Live',
  },
  {
    title: 'Tokyo Shibuya Live',
    url: 'https://www.youtube.com/watch?v=HpdO5Kq3o7Y',
    category: 'YouTube Live',
  },
];

export function buildBookmarkletCode(workspace: WorkspaceMode = 'private'): string {
  const baseUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://your-streamwall-url/';
  const target = `${baseUrl}#add=`;
  const script = `javascript:(()=>{const u=encodeURIComponent(location.href);const t=encodeURIComponent(document.title||'');window.open('${target}'+u+'&ws=${workspace}&title='+t,'_blank','noopener');})();`;
  return script;
}

export function workspaceLabel(mode: WorkspaceMode): string {
  switch (mode) {
    case 'sfw':
      return 'SFW Live';
    case 'private':
      return 'Private Streams';
    case 'direct':
      return 'Direct Video';
  }
}

export function layoutLabel(layout: string): string {
  switch (layout) {
    case 'auto':
      return 'Auto-Fit';
    case 'focus':
      return 'Focus (1+N)';
    case 'grid-2':
      return '2×2';
    case 'grid-3':
      return '3×3';
    case 'grid-4':
      return '4×4';
    case 'cinema':
      return '1-Up';
    default:
      return 'Auto-Fit';
  }
}
