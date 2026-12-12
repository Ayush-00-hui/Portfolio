import { MUSIC_CONFIG } from '../data/musicConfig';

export type PlaylistPlayerState = 'IDLE' | 'WAITING' | 'PLAYING' | 'PAUSED' | 'ERROR';

export type PlaylistErrorCode =
  | 'API_LOAD_FAILED'
  | 'AUTOPLAY_BLOCKED'
  | 'RESTRICTED'
  | 'NOT_FOUND'
  | 'BUFFERING_TIMEOUT'
  | 'PLAYER_ERROR';

export interface TrackMetadata {
  videoId: string | null;
  title: string;
  artist: string;
  artworkUrl: string | null;
}

export interface PlaylistPlayerSnapshot {
  state: PlaylistPlayerState;
  statusText: string;
  errorCode: PlaylistErrorCode | null;
  errorMessage: string | null;
  isReady: boolean;
  playlistId: string;
  playlistUrl: string;
  track: TrackMetadata;
  trackSeq: number;
}

export type PlaylistStateListener = (snapshot: PlaylistPlayerSnapshot) => void;

interface YTPlayerEvent {
  target: YTPlayerInstance;
  data: number;
}

interface YTVideoData {
  video_id?: string;
  author?: string;
  title?: string;
}

interface YTPlayerInstance {
  playVideo(): void;
  pauseVideo(): void;
  playVideoAt?(index: number): void;
  previousVideo?(): void;
  nextVideo?(): void;
  setShuffle?(shufflePlaylist: boolean): void;
  setLoop?(loopPlaylists: boolean): void;
  getPlaylist?(): string[];
  getVideoData?(): YTVideoData;
  getPlaylistIndex?(): number;
  destroy(): void;
  getPlayerState?(): number;
}

interface YTPlayerOptions {
  height?: string | number;
  width?: string | number;
  playerVars?: Record<string, string | number | undefined>;
  events?: {
    onReady?: (event: { target: YTPlayerInstance }) => void;
    onStateChange?: (event: YTPlayerEvent) => void;
    onError?: (event: YTPlayerEvent) => void;
  };
}

interface YTNamespace {
  Player: new (elementId: string | HTMLElement, options: YTPlayerOptions) => YTPlayerInstance;
  PlayerState?: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

const YT_IFRAME_API_SRC = 'https://www.youtube.com/iframe_api';
const YT_STATE = {
  UNSTARTED: -1,
  ENDED: 0,
  PLAYING: 1,
  PAUSED: 2,
  BUFFERING: 3,
  CUED: 5,
} as const;

const AUTOPLAY_GUARD_MS = 4500;
const BUFFERING_TIMEOUT_MS = 15000;
const API_LOAD_TIMEOUT_MS = 10000;

/**
 * Single-instance YouTube IFrame Player API controller for the official playlist.
 * State transitions are driven strictly by real YouTube player events.
 */
export class PlaylistPlayer {
  private readonly mountEl: HTMLElement;
  private readonly listeners = new Set<PlaylistStateListener>();

  private player: YTPlayerInstance | null = null;
  private apiLoadPromise: Promise<void> | null = null;
  private injectedScript: HTMLScriptElement | null = null;
  private creatingPlayer = false;
  private isReady = false;
  private pendingPlay = false;
  private cuePlayAttempted = false;
  private disposed = false;

  private waitingTimer: number | null = null;
  private trackPollTimer: number | null = null;
  private stablePlayTimer: number | null = null;
  private pendingTrackStep: 'prev' | 'next' | null = null;
  private hasConfiguredShuffle = false;
  private hasPickedInitialRandom = false;
  private pendingCycleReshuffle = false;
  private readonly playedIndices = new Set<number>();
  private lastPlayingVideoId: string | null = null;
  private consecutiveErrorCount = 0;
  private state: PlaylistPlayerState = 'IDLE';
  private statusText = '';
  private errorCode: PlaylistErrorCode | null = null;
  private errorMessage: string | null = null;
  private trackSeq = 0;
  private track: TrackMetadata = {
    videoId: null,
    title: 'After Hours Playlist',
    artist: 'YouTube Music',
    artworkUrl: null,
  };

  constructor(mountEl: HTMLElement) {
    this.mountEl = mountEl;
  }

  public getSnapshot(): PlaylistPlayerSnapshot {
    return {
      state: this.state,
      statusText: this.statusText,
      errorCode: this.errorCode,
      errorMessage: this.errorMessage,
      isReady: this.isReady,
      playlistId: MUSIC_CONFIG.playlistId,
      playlistUrl: MUSIC_CONFIG.playlistUrl,
      track: { ...this.track },
      trackSeq: this.trackSeq,
    };
  }

  public subscribe(listener: PlaylistStateListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public toggle(): void {
    if (this.disposed) return;
    if (this.state === 'PLAYING') {
      this.pause();
      return;
    }
    if (this.state === 'WAITING' && this.isReady && this.player) {
      this.requestPlayback();
      return;
    }
    if (this.state === 'ERROR') {
      this.retry();
      return;
    }
    this.play();
  }

  public play(): void {
    if (this.disposed) return;
    this.pendingPlay = true;
    this.cuePlayAttempted = false;
    this.errorCode = null;
    this.errorMessage = null;
    this.setState('WAITING', 'Connecting to YouTube Music...');
    void this.ensurePlayerAndPlay();
  }

  public pause(): void {
    if (this.disposed) return;
    this.pendingPlay = false;
    this.clearWaitingTimer();
    this.clearStablePlayTimer();
    this.stopTrackPolling();
    if (this.player && this.isReady) {
      this.player.pauseVideo();
    } else {
      this.setState('PAUSED', 'Paused');
    }
  }

  public previous(): void {
    if (this.disposed) return;
    this.errorCode = null;
    this.errorMessage = null;
    if (this.player && this.isReady) {
      this.pendingPlay = true;
      this.trackSeq++;
      this.setState('WAITING', 'Previous track...');
      try {
        this.player.previousVideo?.();
      } catch {
        this.requestPlayback();
      }
      window.setTimeout(() => this.refreshTrackMetadata(true), 180);
      return;
    }
    this.pendingTrackStep = 'prev';
    this.play();
  }

  public next(): void {
    if (this.disposed) return;
    this.errorCode = null;
    this.errorMessage = null;
    if (this.player && this.isReady) {
      this.pendingPlay = true;
      this.trackSeq++;
      this.setState('WAITING', 'Next track...');
      try {
        this.player.nextVideo?.();
      } catch {
        this.requestPlayback();
      }
      window.setTimeout(() => this.refreshTrackMetadata(true), 180);
      return;
    }
    this.pendingTrackStep = 'next';
    this.play();
  }

  public retry(): void {
    if (this.disposed) return;
    this.clearWaitingTimer();
    this.clearStablePlayTimer();
    this.stopTrackPolling();
    this.consecutiveErrorCount = 0;
    this.errorCode = null;
    this.errorMessage = null;

    if (this.apiLoadPromise && !window.YT?.Player) {
      this.apiLoadPromise = null;
    }

    if (!this.isReady && this.player) {
      try {
        this.player.destroy();
      } catch {
        // Ignore teardown errors from partially initialized iframe
      }
      this.player = null;
      this.creatingPlayer = false;
    }

    this.play();
  }

  public dispose(): void {
    this.disposed = true;
    this.pendingPlay = false;
    this.clearWaitingTimer();
    this.clearStablePlayTimer();
    this.stopTrackPolling();
    this.listeners.clear();
    if (this.player) {
      try {
        this.player.destroy();
      } catch {
        // Ignore teardown errors
      }
      this.player = null;
    }
  }

  private async ensurePlayerAndPlay(): Promise<void> {
    try {
      await this.loadYouTubeApi();
      if (this.disposed) return;

      if (!this.player && !this.creatingPlayer) {
        this.createSinglePlayer();
      } else if (this.player && this.isReady && this.pendingPlay) {
        this.requestPlayback();
      }
    } catch (err) {
      if (this.disposed) return;
      this.pendingPlay = false;
      this.clearWaitingTimer();
      this.setError(
        'API_LOAD_FAILED',
        err instanceof Error ? err.message : 'Could not load YouTube IFrame Player API.'
      );
    }
  }

  private loadYouTubeApi(): Promise<void> {
    if (window.YT?.Player) {
      return Promise.resolve();
    }
    if (this.apiLoadPromise) {
      return this.apiLoadPromise;
    }

    this.apiLoadPromise = new Promise<void>((resolve, reject) => {
      let settled = false;
      const finishOk = (): void => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutId);
        resolve();
      };
      const finishErr = (msg: string): void => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timeoutId);
        this.apiLoadPromise = null;
        if (this.injectedScript && !window.YT?.Player) {
          this.injectedScript.remove();
          this.injectedScript = null;
        }
        reject(new Error(msg));
      };

      const timeoutId = window.setTimeout(() => {
        finishErr('YouTube IFrame API timed out. Check network or open playlist directly.');
      }, API_LOAD_TIMEOUT_MS);

      const prevReady = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        try {
          prevReady?.();
        } finally {
          if (window.YT?.Player) {
            finishOk();
          } else {
            finishErr('YouTube IFrame API loaded without Player constructor.');
          }
        }
      };

      const existingScript = document.querySelector<HTMLScriptElement>(
        `script[src="${YT_IFRAME_API_SRC}"]`
      );
      if (existingScript && !window.YT?.Player && existingScript === this.injectedScript) {
        existingScript.remove();
        this.injectedScript = null;
      }

      const activeScript = document.querySelector<HTMLScriptElement>(
        `script[src="${YT_IFRAME_API_SRC}"]`
      );
      if (!activeScript) {
        const script = document.createElement('script');
        script.src = YT_IFRAME_API_SRC;
        script.async = true;
        script.onerror = () => finishErr('Unable to load YouTube IFrame Player API.');
        this.injectedScript = script;
        document.head.appendChild(script);
      } else if (window.YT?.Player) {
        finishOk();
      }
    });

    return this.apiLoadPromise;
  }

  private createSinglePlayer(): void {
    const YT = window.YT;
    if (!YT?.Player || this.player || this.creatingPlayer) return;

    this.creatingPlayer = true;
    const origin =
      window.location.origin && window.location.origin !== 'null'
        ? window.location.origin
        : undefined;

    this.mountEl.replaceChildren();
    try {
      this.player = new YT.Player(this.mountEl, {
        width: '100%',
        height: '100%',
        playerVars: {
          listType: 'playlist',
          list: MUSIC_CONFIG.playlistId,
          autoplay: 0,
          controls: 1,
          rel: 0,
          modestbranding: 1,
          playsinline: 1,
          enablejsapi: 1,
          ...(origin ? { origin } : {}),
        },
        events: {
          onReady: () => {
            if (this.disposed) return;
            this.creatingPlayer = false;
            this.isReady = true;
            this.applyInitialShuffle();
            this.refreshTrackMetadata(false);
            if (this.pendingTrackStep && this.player) {
              const step = this.pendingTrackStep;
              this.pendingTrackStep = null;
              this.hasPickedInitialRandom = true;
              if (step === 'next') this.player.nextVideo?.();
              else this.player.previousVideo?.();
              window.setTimeout(() => this.refreshTrackMetadata(true), 220);
            } else if (this.pendingPlay) {
              this.requestPlayback();
            }
          },
          onStateChange: (event) => {
            if (this.disposed) return;
            this.handleYTStateChange(event.data);
          },
          onError: (event) => {
            if (this.disposed) return;
            this.handleYTError(event.data);
          },
        },
      });
    } catch {
      this.creatingPlayer = false;
      this.pendingPlay = false;
      this.clearWaitingTimer();
      this.setError('PLAYER_ERROR', 'Unable to initialize YouTube Music player.');
    }
  }

  private applyInitialShuffle(): void {
    if (!this.player || this.hasConfiguredShuffle) return;
    this.hasConfiguredShuffle = true;
    try {
      this.player.setShuffle?.(true);
      this.player.setLoop?.(false);
    } catch {
      // Ignore optional shuffle call failures on partial mocks
    }
  }

  private pickRandomizedIndex(list: readonly string[]): number {
    if (list.length <= 1) return 0;
    let idx = Math.floor(Math.random() * list.length);
    if (this.lastPlayingVideoId && list[idx] === this.lastPlayingVideoId) {
      idx = (idx + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
    }
    return idx;
  }

  private requestPlayback(): void {
    if (!this.player || !this.isReady) return;
    this.setState('WAITING', 'Starting YouTube Music playback...');
    this.startWaitingTimer(AUTOPLAY_GUARD_MS, 'AUTOPLAY_BLOCKED');
    try {
      if (!this.hasPickedInitialRandom) {
        this.hasPickedInitialRandom = true;
        const playlist = this.player.getPlaylist?.();
        if (Array.isArray(playlist) && playlist.length > 1 && this.player.playVideoAt) {
          this.player.playVideoAt(this.pickRandomizedIndex(playlist));
          return;
        }
      }
      this.player.playVideo();
    } catch {
      this.pendingPlay = false;
      this.clearWaitingTimer();
      this.setError(
        'AUTOPLAY_BLOCKED',
        'Playback could not start automatically. Press Play in the YouTube player or Retry.'
      );
    }
  }

  private handleYTStateChange(ytState: number): void {
    const states = window.YT?.PlayerState ?? YT_STATE;

    if (ytState === states.PLAYING) {
      this.pendingPlay = false;
      this.cuePlayAttempted = false;
      this.clearWaitingTimer();
      this.scheduleStablePlayReset();
      this.errorCode = null;
      this.errorMessage = null;
      this.refreshTrackMetadata(false);

      // Avoid immediate back-to-back repeat cleanly right after a full cycle reshuffle
      if (this.pendingCycleReshuffle) {
        this.pendingCycleReshuffle = false;
        const playlist = this.player?.getPlaylist?.();
        if (
          this.track.videoId &&
          this.track.videoId === this.lastPlayingVideoId &&
          Array.isArray(playlist) &&
          playlist.length > 1
        ) {
          this.player?.nextVideo?.();
          return;
        }
      }

      if (this.track.videoId) {
        this.lastPlayingVideoId = this.track.videoId;
      }
      const activeIdx = this.player?.getPlaylistIndex?.();
      if (typeof activeIdx === 'number' && activeIdx >= 0) {
        this.playedIndices.add(activeIdx);
      }
      this.startTrackPolling();
      this.setState('PLAYING', 'Playing');
      return;
    }

    if (ytState === states.BUFFERING) {
      this.startWaitingTimer(BUFFERING_TIMEOUT_MS, 'BUFFERING_TIMEOUT');
      this.refreshTrackMetadata(false);
      this.setState('WAITING', 'Buffering...');
      return;
    }

    if (ytState === states.PAUSED) {
      this.pendingPlay = false;
      this.clearWaitingTimer();
      this.clearStablePlayTimer();
      this.stopTrackPolling();
      this.refreshTrackMetadata(false);
      this.setState('PAUSED', 'Paused');
      return;
    }

    if (ytState === states.ENDED) {
      this.pendingPlay = false;
      this.clearWaitingTimer();
      this.clearStablePlayTimer();
      this.stopTrackPolling();
      if (this.player && this.isReady) {
        const playlist = this.player.getPlaylist?.();
        const total = Array.isArray(playlist) ? playlist.length : 0;
        const curIdx = this.player.getPlaylistIndex?.();
        if (typeof curIdx === 'number' && curIdx >= 0 && curIdx < total) {
          this.playedIndices.add(curIdx);
        }

        const cycleComplete = total <= 1 || this.playedIndices.size >= total;
        try {
          if (cycleComplete) {
            // Full playlist cycle complete -> reshuffle once cleanly avoiding immediate repeat
            this.playedIndices.clear();
            this.pendingCycleReshuffle = true;
            this.player.setShuffle?.(true);
            if (total > 1 && this.player.playVideoAt) {
              this.player.playVideoAt(this.pickRandomizedIndex(playlist!));
            } else {
              this.player.nextVideo?.();
            }
            this.setState('WAITING', 'Shuffling next cycle...');
          } else {
            // Single track finished mid-cycle -> continue current shuffled order without reshuffling
            this.pendingCycleReshuffle = false;
            let nextIdx = -1;
            const candidate = typeof curIdx === 'number' && curIdx >= 0 ? (curIdx + 1) % total : 0;
            if (!this.playedIndices.has(candidate)) {
              nextIdx = candidate;
            } else {
              for (let i = 0; i < total; i++) {
                if (!this.playedIndices.has(i)) {
                  nextIdx = i;
                  break;
                }
              }
            }
            if (nextIdx >= 0 && this.player.playVideoAt) {
              this.player.playVideoAt(nextIdx);
            } else {
              this.player.nextVideo?.();
            }
            this.setState('WAITING', 'Next shuffled track...');
          }
          return;
        } catch {
          // Fall through cleanly if player refuses advance
        }
      }
      this.setState('IDLE', '');
      return;
    }

    if (ytState === states.CUED) {
      this.refreshTrackMetadata(false);
      if (this.pendingPlay && !this.cuePlayAttempted) {
        this.cuePlayAttempted = true;
        this.requestPlayback();
      } else if (!this.pendingPlay && this.state !== 'ERROR') {
        this.clearWaitingTimer();
        this.setState('IDLE', '');
      }
      return;
    }

    if (ytState === states.UNSTARTED && this.pendingPlay) {
      this.setState('WAITING', 'Waiting for YouTube Music...');
    }
  }

  private handleYTError(code: number): void {
    this.creatingPlayer = false;
    this.pendingPlay = false;
    this.clearWaitingTimer();
    this.clearStablePlayTimer();
    this.stopTrackPolling();
    this.consecutiveErrorCount++;

    // Gracefully skip at most 1 unavailable track when playlist has multiple tracks (no infinite loop)
    const playlist = this.player?.getPlaylist?.();
    if (
      (code === 100 || code === 101 || code === 150) &&
      this.consecutiveErrorCount === 1 &&
      this.player &&
      this.isReady &&
      Array.isArray(playlist) &&
      playlist.length > 1
    ) {
      this.pendingPlay = true;
      this.setState('WAITING', 'Skipping unavailable track...');
      this.startWaitingTimer(BUFFERING_TIMEOUT_MS, 'BUFFERING_TIMEOUT');
      try {
        this.player.nextVideo?.();
        return;
      } catch {
        // Fall through to structured error state cleanly
      }
    }

    switch (code) {
      case 2:
        this.setError('PLAYER_ERROR', 'Invalid YouTube playlist parameter.');
        break;
      case 5:
        this.setError('PLAYER_ERROR', 'HTML5 player error in YouTube embed.');
        break;
      case 100:
        this.setError('NOT_FOUND', 'Playlist or video is unavailable or private.');
        break;
      case 101:
      case 150:
        this.setError(
          'RESTRICTED',
          'This track or playlist cannot be embedded here. Open in YouTube Music.'
        );
        break;
      default:
        this.setError('PLAYER_ERROR', `YouTube player error (${code}).`);
        break;
    }
  }

  private startWaitingTimer(ms: number, timeoutCode: 'AUTOPLAY_BLOCKED' | 'BUFFERING_TIMEOUT'): void {
    this.clearWaitingTimer();
    this.waitingTimer = window.setTimeout(() => {
      if (this.disposed || this.state !== 'WAITING') return;
      this.pendingPlay = false;
      if (timeoutCode === 'AUTOPLAY_BLOCKED') {
        this.setError(
          'AUTOPLAY_BLOCKED',
          'Browser blocked automatic playback. Click Play inside the YouTube player or Retry.'
        );
      } else {
        this.setError(
          'BUFFERING_TIMEOUT',
          'Playback timed out while buffering. Retry or open in YouTube Music.'
        );
      }
    }, ms);
  }

  private refreshTrackMetadata(emitIfChanged: boolean): void {
    // Audit note: getVideoData() is an undocumented YT IFrame internal method; fail safely if absent.
    if (this.disposed || typeof this.player?.getVideoData !== 'function') return;
    let data: YTVideoData | undefined;
    try {
      data = this.player.getVideoData();
    } catch {
      return;
    }
    if (!data || typeof data !== 'object') return;

    const rawId = typeof data.video_id === 'string' && data.video_id.trim() ? data.video_id.trim() : null;
    const rawTitle = typeof data.title === 'string' && data.title.trim() ? data.title.trim() : null;
    let nextArtist = this.track.artist;
    if (typeof data.author === 'string' && data.author.trim()) {
      const trimmedAuthor = data.author.trim();
      if (/\s*-\s*Topic$/i.test(trimmedAuthor)) {
        nextArtist = trimmedAuthor.replace(/\s*-\s*Topic$/i, '').trim();
      } else {
        // Avoid presenting arbitrary uploader channel names as confirmed artist credits
        nextArtist = `YouTube · ${trimmedAuthor}`;
      }
    } else if (rawTitle) {
      nextArtist = 'YouTube Music';
    }

    const nextTitle = rawTitle || this.track.title;
    const nextArtwork = rawId ? `https://i.ytimg.com/vi/${encodeURIComponent(rawId)}/hqdefault.jpg` : this.track.artworkUrl;

    const changed =
      rawId !== this.track.videoId ||
      nextTitle !== this.track.title ||
      nextArtist !== this.track.artist;

    if (changed) {
      this.track = {
        videoId: rawId,
        title: nextTitle,
        artist: nextArtist,
        artworkUrl: nextArtwork,
      };
      this.trackSeq++;
      if (emitIfChanged) {
        this.emit();
      }
    }
  }

  private startTrackPolling(): void {
    if (this.trackPollTimer !== null) return;
    this.trackPollTimer = window.setInterval(() => {
      if (this.disposed || this.state !== 'PLAYING') {
        this.stopTrackPolling();
        return;
      }
      this.refreshTrackMetadata(true);
    }, 1200);
  }

  private stopTrackPolling(): void {
    if (this.trackPollTimer !== null) {
      window.clearInterval(this.trackPollTimer);
      this.trackPollTimer = null;
    }
  }

  private scheduleStablePlayReset(): void {
    this.clearStablePlayTimer();
    this.stablePlayTimer = window.setTimeout(() => {
      this.stablePlayTimer = null;
      if (!this.disposed && this.state === 'PLAYING') {
        this.consecutiveErrorCount = 0;
      }
    }, 2500);
  }

  private clearStablePlayTimer(): void {
    if (this.stablePlayTimer !== null) {
      window.clearTimeout(this.stablePlayTimer);
      this.stablePlayTimer = null;
    }
  }

  private clearWaitingTimer(): void {
    if (this.waitingTimer !== null) {
      window.clearTimeout(this.waitingTimer);
      this.waitingTimer = null;
    }
  }

  private setState(state: PlaylistPlayerState, statusText: string): void {
    this.state = state;
    this.statusText = statusText;
    this.emit();
  }

  private setError(code: PlaylistErrorCode, message: string): void {
    this.state = 'ERROR';
    this.errorCode = code;
    this.errorMessage = message;
    this.statusText = message;
    this.emit();
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }
}
