/**
 * Official YouTube Music playlist configuration for AFTER HOURS.
 * Never autoplays; playback starts only on explicit user interaction.
 */
export interface MusicConfig {
  provider: 'youtube';
  playlistId: string;
  playlistUrl: string;
  embedUrl: string;
}

export const MUSIC_PLAYLIST_ID = 'PLUEgsaImtsUk' as const;
export const MUSIC_PLAYLIST_URL =
  'https://music.youtube.com/playlist?list=PLUEgsaImtsUk&si=BkioxR_5562ou-hK&drli=1' as const;

export const MUSIC_CONFIG: MusicConfig = {
  provider: 'youtube',
  playlistId: MUSIC_PLAYLIST_ID,
  playlistUrl: MUSIC_PLAYLIST_URL,
  embedUrl: `https://www.youtube.com/embed/videoseries?list=${MUSIC_PLAYLIST_ID}`,
};
