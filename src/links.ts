import type { Song } from "./data";

export type Service = "spotify" | "youtube" | "apple" | "tidal";
export type StreamingLink = { service: Service; label: string; url: string };

// Only Apple has a track ID in our data; the others open a search, which almost always lands on the song.
export function streamingLinks(song: Song): StreamingLink[] {
  const q = encodeURIComponent(`${song.artist} ${song.title}`);
  return [
    { service: "spotify", label: "Spotify", url: `https://open.spotify.com/search/${q}` },
    { service: "youtube", label: "YouTube", url: `https://www.youtube.com/results?search_query=${q}` },
    {
      service: "apple",
      label: "Apple Music",
      url: song.itunesId ? `https://music.apple.com/pl/song/${song.itunesId}` : `https://music.apple.com/pl/search?term=${q}`,
    },
    { service: "tidal", label: "Tidal", url: `https://listen.tidal.com/search?q=${q}` },
  ];
}
