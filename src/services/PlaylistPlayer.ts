import { MUSIC_CONFIG } from '../data/musicConfig';

export type PlaylistPlayerState = 'IDLE' | 'WAITING' | 'PLAYING' | 'PAUSED' | 'ERROR';

export type PlaylistErrorCode =
  | 'API_LOAD_FAILED'
  | 'AUTOPLAY_BLOCKED'
  | 'RESTRICTED'
  | 'NOT_FOUND'
  | 'BUFFERING_TIMEOUT'
  | 'PLAYER_ERROR';

export interface PlaylistPlayerSnapshot {
  state: PlaylistPlayerState;
  statusText: string;
  errorCode: PlaylistErrorCode | null;
  errorMessage: string | null;
  isReady: boolean;
  playlistId: string;
  playlistUrl: string;
}

export type PlaylistStateListener = (snapshot: PlaylistPlayerSnapshot) => void;

interface YTPlayerEvent {
  target: YTPlayerInstance;
  data: number;
}

interface YTPlayerInstance {
  playVideo(): void;
  pauseVideo(): void;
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
  private state: PlaylistPlayerState = 'IDLE';
  private statusText = 'Ready · YouTube Music playlist';
  private errorCode: PlaylistErrorCode | null = null;
  private errorMessage: string | null = null;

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
    if (this.player && this.isReady) {
      this.player.pauseVideo();
    } else {
      this.setState('PAUSED', 'Paused');
    }
  }

  public retry(): void {
    if (this.disposed) return;
    this.clearWaitingTimer();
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
            if (this.pendingPlay) {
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

  private requestPlayback(): void {
    if (!this.player || !this.isReady) return;
    this.setState('WAITING', 'Starting YouTube Music playback...');
    this.startWaitingTimer(AUTOPLAY_GUARD_MS, 'AUTOPLAY_BLOCKED');
    try {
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
      this.errorCode = null;
      this.errorMessage = null;
      this.setState('PLAYING', 'Playing YouTube Music playlist');
      return;
    }

    if (ytState === states.BUFFERING) {
      this.startWaitingTimer(BUFFERING_TIMEOUT_MS, 'BUFFERING_TIMEOUT');
      this.setState('WAITING', 'Buffering playlist...');
      return;
    }

    if (ytState === states.PAUSED) {
      this.pendingPlay = false;
      this.clearWaitingTimer();
      this.setState('PAUSED', 'Paused');
      return;
    }

    if (ytState === states.ENDED) {
      this.pendingPlay = false;
      this.clearWaitingTimer();
      this.setState('IDLE', 'Playlist ended');
      return;
    }

    if (ytState === states.CUED) {
      if (this.pendingPlay && !this.cuePlayAttempted) {
        this.cuePlayAttempted = true;
        this.requestPlayback();
      } else if (!this.pendingPlay && this.state !== 'ERROR') {
        this.clearWaitingTimer();
        this.setState('IDLE', 'Ready · YouTube Music playlist');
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
