import { CustomUrlTemplate, ParsedStreamResult, PlaybackType, StreamTile } from '../types';

export function createId(prefix = 'sw'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 10)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Extracts a safe http/https URL if the user pasted a raw <iframe> snippet.
 * Never injects raw HTML into the DOM.
 */
function extractIframeSrc(input: string): string | null {
  const trimmed = input.trim();
  if (!/^<iframe[\s>]/i.test(trimmed)) return null;
  const match = trimmed.match(/src\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
  if (!match) return null;
  const src = (match[1] || match[2] || match[3] || '').trim();
  if (!src) return null;
  if (src.startsWith('//')) return `https:${src}`;
  return src;
}

/**
 * Validates and normalizes URLs, prefixing https:// when a bare domain is entered.
 */
export function normalizeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const iframeSrc = extractIframeSrc(trimmed);
  let candidate = iframeSrc ?? trimmed;

  if (candidate.startsWith('//')) {
    candidate = `https:${candidate}`;
  } else if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate)) {
    // Reject javascript:, data:, blob: unless handled separately
    if (/^(javascript|data|vbscript|file):/i.test(candidate)) {
      return null;
    }
    // Check if it looks like a domain/host
    if (/^[\w.-]+\.[a-zA-Z]{2,}(\/.*)?$/.test(candidate) || /^localhost(:\d+)?(\/.*)?$/i.test(candidate)) {
      candidate = `https://${candidate}`;
    } else {
      return null;
    }
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function getHostLabel(urlStr: string): string {
  try {
    const host = new URL(urlStr).hostname.replace(/^www\./i, '');
    return host || 'Stream';
  } catch {
    return 'Stream';
  }
}

function titleFromUrl(urlStr: string, fallback: string): string {
  try {
    const parsed = new URL(urlStr);
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (segments.length > 0) {
      const last = decodeURIComponent(segments[segments.length - 1])
        .replace(/\.(m3u8|mp4|webm|ogg|mov|m4v|mkv)$/i, '')
        .replace(/[-_]+/g, ' ')
        .trim();
      if (last.length >= 2 && last.length <= 42 && !/^(watch|embed|live|index|playlist|video)$/i.test(last)) {
        return last;
      }
      if (segments.length > 1) {
        const prev = decodeURIComponent(segments[segments.length - 2])
          .replace(/[-_]+/g, ' ')
          .trim();
        if (prev.length >= 2 && prev.length <= 42) {
          return prev;
        }
      }
    }
    return fallback;
  } catch {
    return fallback;
  }
}

function getTwitchParent(): string {
  if (typeof window !== 'undefined' && window.location.hostname) {
    return window.location.hostname;
  }
  return 'localhost';
}

export function buildYouTubeEmbedUrl(videoId: string, muted: boolean): string {
  const params = new URLSearchParams({
    autoplay: '1',
    mute: muted ? '1' : '0',
    rel: '0',
    modestbranding: '1',
    playsinline: '1',
    enablejsapi: '1',
  });
  return `https://www.youtube.com/embed/${videoId}?${params.toString()}`;
}

export function buildTwitchEmbedUrl(channel: string, muted: boolean, isVideo = false): string {
  const params = new URLSearchParams({
    parent: getTwitchParent(),
    autoplay: 'true',
    muted: muted ? 'true' : 'false',
  });
  if (isVideo) {
    params.set('video', channel);
  } else {
    params.set('channel', channel);
  }
  return `https://player.twitch.tv/?${params.toString()}`;
}

export function withMutedParam(tile: StreamTile, effectiveMuted: boolean): string {
  if (tile.playbackType === 'youtube') {
    try {
      const u = new URL(tile.playerUrl);
      u.searchParams.set('mute', effectiveMuted ? '1' : '0');
      return u.toString();
    } catch {
      return tile.playerUrl;
    }
  }
  if (tile.playbackType === 'twitch') {
    try {
      const u = new URL(tile.playerUrl);
      u.searchParams.set('muted', effectiveMuted ? 'true' : 'false');
      u.searchParams.set('parent', getTwitchParent());
      return u.toString();
    } catch {
      return tile.playerUrl;
    }
  }
  if (tile.playbackType === 'kick') {
    try {
      const u = new URL(tile.playerUrl);
      u.searchParams.set('muted', effectiveMuted ? 'true' : 'false');
      return u.toString();
    } catch {
      return tile.playerUrl;
    }
  }
  return tile.playerUrl;
}

export function parseStreamInput(
  rawInput: string,
  options?: { muted?: boolean; customTemplates?: CustomUrlTemplate[]; originalUrlOverride?: string }
): ParsedStreamResult {
  const muted = options?.muted ?? true;
  const templates = options?.customTemplates ?? [];
  const rawTrimmed = rawInput.trim();

  if (!rawTrimmed) {
    return {
      title: '',
      originalUrl: '',
      rawSource: rawTrimmed,
      playerUrl: '',
      playbackType: 'embed',
      sourceLabel: 'Embed',
      isValid: false,
      error: 'Enter a stream link, HLS URL, video URL, or iframe snippet.',
    };
  }

  const normalized = normalizeUrl(rawTrimmed);
  if (!normalized) {
    return {
      title: '',
      originalUrl: '',
      rawSource: rawTrimmed,
      playerUrl: '',
      playbackType: 'embed',
      sourceLabel: 'Invalid',
      isValid: false,
      error: 'Could not find a valid http:// or https:// link.',
    };
  }

  const parsed = new URL(normalized);
  const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
  const path = parsed.pathname;
  const originalUrl =
    (options?.originalUrlOverride && normalizeUrl(options.originalUrlOverride)) || normalized;

  // 1. Direct HLS (.m3u8)
  if (/\.m3u8(\?|$)/i.test(normalized) || path.toLowerCase().endsWith('.m3u8')) {
    return {
      title: titleFromUrl(normalized, `${getHostLabel(normalized)} HLS`),
      originalUrl,
      rawSource: rawTrimmed,
      playerUrl: normalized,
      playbackType: 'hls',
      sourceLabel: 'HLS',
      suggestedWorkspace: 'direct',
      isValid: true,
    };
  }

  // 2. Direct HTML5 video (.mp4, .webm, .ogg, .mov, .m4v)
  if (/\.(mp4|webm|ogg|ogv|mov|m4v)(\?|$)/i.test(normalized)) {
    return {
      title: titleFromUrl(normalized, getHostLabel(normalized)),
      originalUrl,
      rawSource: rawTrimmed,
      playerUrl: normalized,
      playbackType: 'video',
      sourceLabel: 'Video',
      suggestedWorkspace: 'direct',
      isValid: true,
    };
  }

  // 3. YouTube (watch, youtu.be, live, shorts, embed)
  if (
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtu.be' ||
    host === 'youtube-nocookie.com'
  ) {
    let videoId: string | null = null;
    if (host === 'youtu.be') {
      videoId = path.split('/').filter(Boolean)[0] || null;
    } else if (path.startsWith('/watch')) {
      videoId = parsed.searchParams.get('v');
    } else if (path.startsWith('/live/')) {
      videoId = path.split('/')[2] || null;
    } else if (path.startsWith('/shorts/')) {
      videoId = path.split('/')[2] || null;
    } else if (path.startsWith('/embed/')) {
      videoId = path.split('/')[2] || null;
    }

    if (videoId) {
      const cleanId = videoId.replace(/[^a-zA-Z0-9_-]/g, '');
      const cleanOriginal =
        options?.originalUrlOverride && normalizeUrl(options.originalUrlOverride)
          ? normalizeUrl(options.originalUrlOverride)!
          : `https://www.youtube.com/watch?v=${cleanId}`;
      return {
        title: `YouTube · ${cleanId}`,
        originalUrl: cleanOriginal,
        rawSource: rawTrimmed,
        playerUrl: buildYouTubeEmbedUrl(cleanId, muted),
        playbackType: 'youtube',
        sourceLabel: 'YouTube',
        suggestedWorkspace: 'sfw',
        isValid: true,
      };
    }

    // Channel live fallback e.g. youtube.com/@handle/live
    const handleMatch = path.match(/^\/(@[^/]+)/);
    if (handleMatch) {
      return {
        title: handleMatch[1],
        originalUrl: normalized,
        rawSource: rawTrimmed,
        playerUrl: normalized,
        playbackType: 'embed',
        sourceLabel: 'YouTube',
        suggestedWorkspace: 'sfw',
        isValid: true,
      };
    }
  }

  // 4. Twitch channels & VODs
  if (host === 'twitch.tv' || host === 'm.twitch.tv' || host === 'player.twitch.tv') {
    if (host === 'player.twitch.tv') {
      const channel = parsed.searchParams.get('channel');
      const video = parsed.searchParams.get('video');
      const target = channel || video || 'twitch';
      return {
        title: channel ? `Twitch · ${channel}` : `Twitch VOD · ${target}`,
        originalUrl: channel
          ? `https://www.twitch.tv/${channel}`
          : video
            ? `https://www.twitch.tv/videos/${video.replace(/^v/, '')}`
            : normalized,
        rawSource: rawTrimmed,
        playerUrl: buildTwitchEmbedUrl(target, muted, Boolean(video && !channel)),
        playbackType: 'twitch',
        sourceLabel: 'Twitch',
        suggestedWorkspace: 'sfw',
        isValid: true,
      };
    }

    const parts = path.split('/').filter(Boolean);
    if (parts[0] === 'videos' && parts[1]) {
      return {
        title: `Twitch VOD · ${parts[1]}`,
        originalUrl: normalized,
        rawSource: rawTrimmed,
        playerUrl: buildTwitchEmbedUrl(`v${parts[1]}`, muted, true),
        playbackType: 'twitch',
        sourceLabel: 'Twitch',
        suggestedWorkspace: 'sfw',
        isValid: true,
      };
    }
    if (parts.length > 0 && !/^(directory|settings|subscriptions|downloads|turbo)$/i.test(parts[0])) {
      const channel = parts[0];
      return {
        title: channel,
        originalUrl: `https://www.twitch.tv/${channel}`,
        rawSource: rawTrimmed,
        playerUrl: buildTwitchEmbedUrl(channel, muted, false),
        playbackType: 'twitch',
        sourceLabel: 'Twitch',
        suggestedWorkspace: 'sfw',
        isValid: true,
      };
    }
  }

  // 5. Kick channels
  if (host === 'kick.com' || host === 'player.kick.com') {
    const parts = path.split('/').filter(Boolean);
    if (parts.length > 0 && !/^(categories|browse|following)$/i.test(parts[0])) {
      const channel = parts[0];
      return {
        title: channel,
        originalUrl: `https://kick.com/${channel}`,
        rawSource: rawTrimmed,
        playerUrl: `https://player.kick.com/${encodeURIComponent(channel)}?autoplay=true&muted=${muted ? 'true' : 'false'}`,
        playbackType: 'kick',
        sourceLabel: 'Kick',
        suggestedWorkspace: 'sfw',
        isValid: true,
      };
    }
  }

  // 6. User-defined custom URL templates (stored locally in Defaults/Connect)
  for (const tpl of templates) {
    const matchDomain = tpl.domainMatch.trim().replace(/^www\./i, '').toLowerCase();
    if (matchDomain && tpl.embedTemplate.includes('{id}') && host.includes(matchDomain)) {
      const segs = path.split('/').filter(Boolean);
      const id = segs[segs.length - 1];
      if (id) {
        const computed = tpl.embedTemplate.replace(/\{id\}/g, encodeURIComponent(id));
        const validComputed = normalizeUrl(computed);
        if (validComputed) {
          return {
            title: `${id}`,
            originalUrl: normalized,
            rawSource: rawTrimmed,
            playerUrl: validComputed,
            playbackType: 'embed',
            sourceLabel: tpl.label.trim() || getHostLabel(normalized),
            isValid: true,
          };
        }
      }
    }
  }

  // 7. Generic HTTPS embed / iframe link
  const hostLabel = getHostLabel(normalized);
  return {
    title: titleFromUrl(normalized, hostLabel),
    originalUrl,
    rawSource: rawTrimmed,
    playerUrl: normalized,
    playbackType: 'embed',
    sourceLabel: hostLabel,
    isValid: true,
  };
}

/**
 * Splits a multi-line or pasted text block into individual parseable items.
 */
export function splitBatchInput(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];
  // Keep a single multiline iframe snippet intact
  if (/^<iframe[\s\S]*<\/iframe>$/i.test(trimmed)) {
    return [trimmed];
  }
  return trimmed
    .split(/\r?\n+/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

export function playbackTypeLabel(type: PlaybackType): string {
  switch (type) {
    case 'youtube':
      return 'YouTube';
    case 'twitch':
      return 'Twitch';
    case 'kick':
      return 'Kick';
    case 'hls':
      return 'HLS';
    case 'video':
      return 'Video';
    case 'local':
      return 'Local File';
    case 'embed':
      return 'Embed';
  }
}

export function formatHotkeyDisplay(codeCombo: string): string {
  if (!codeCombo) return 'None';
  return codeCombo
    .split('+')
    .map((part) => {
      if (part === 'Control') return 'Ctrl';
      if (part === 'Meta') return 'Cmd';
      if (part.startsWith('Key')) return part.slice(3);
      if (part.startsWith('Digit')) return part.slice(5);
      return part;
    })
    .join(' + ');
}

export function matchesHotkeyEvent(e: KeyboardEvent, combo: string): boolean {
  if (!combo) return false;
  const parts = combo.split('+');
  const needsAlt = parts.includes('Alt');
  const needsShift = parts.includes('Shift');
  const needsCtrl = parts.includes('Control');
  const needsMeta = parts.includes('Meta');
  const keyCode = parts[parts.length - 1];

  return (
    e.altKey === needsAlt &&
    e.shiftKey === needsShift &&
    e.ctrlKey === needsCtrl &&
    e.metaKey === needsMeta &&
    (e.code === keyCode || e.key.toUpperCase() === keyCode.toUpperCase())
  );
}
