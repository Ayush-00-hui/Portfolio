/**
 * Editable Playlist Configuration for AFTER HOURS.
 * Paste your official Spotify or YouTube playlist URL below when ready.
 * Never autoplays; music starts only on explicit user click.
 */
export interface MusicConfig {
  provider: 'spotify' | 'youtube' | 'none';
  playlistUrl: string;
  embedUrl: string;
}

export const MUSIC_CONFIG: MusicConfig = {
  provider: 'none',
  playlistUrl: '',
  embedUrl: '',
};
