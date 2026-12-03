// YouTube URL forms that count as videos. See "Bookmarks" in spec/vault-format.md.
// No lookbehind: some iOS versions don't support it.
const VIDEO_URL =
  /^https?:\/\/(?:(?:www\.|m\.|music\.)?youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/|embed\/|live\/)|(?:www\.)?youtube-nocookie\.com\/embed\/|youtu\.be\/)([\w-]{11})(?![\w-])/i;

/** The video id of a YouTube URL, or undefined for other URLs. */
export function videoId(url: string): string | undefined {
  return VIDEO_URL.exec(url.trim())?.[1];
}

/** A time in a YouTube URL: seconds ("95", "95s") or hours, minutes and seconds ("1h2m3s"). */
const START_TIME = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/i;

/** The `t` or `start` parameter of a URL, in its query or after `#`. */
const START_PARAMETER = /[?&#](?:t|start)=([^&#]*)/i;

/**
 * Where a YouTube URL starts its video, in seconds, from its `t` or `start` parameter. 0 when it
 * has none or it can't be read.
 */
export function videoStart(url: string): number {
  const value = START_PARAMETER.exec(url.trim())?.[1];
  const match = value ? START_TIME.exec(value) : null;
  if (!match) return 0;
  const [, hours = "0", minutes = "0", seconds = "0"] = match;
  return Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
}

/** YouTube's 320 × 180 thumbnail of a video, for lists. */
export function videoThumbnail(id: string): string {
  return `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
}
