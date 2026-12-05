import { siApplemusic, siSpotify, siTidal, siYoutube } from "simple-icons";
import type { Song } from "./data";
import { type Service, streamingLinks } from "./links";

const ICONS: Record<Service, { path: string }> = {
  spotify: siSpotify,
  youtube: siYoutube,
  apple: siApplemusic,
  tidal: siTidal,
};

export function StreamingLinks({ song }: { song: Song }) {
  return (
    <ul className="streaming" aria-label={`Cała piosenka: ${song.artist}, ${song.title}`}>
      {streamingLinks(song).map((link) => (
        <li key={link.service}>
          <a
            className="streaming-link"
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Posłuchaj w ${link.label}: ${song.artist}, ${song.title}`}
            title={link.label}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={ICONS[link.service].path} />
            </svg>
          </a>
        </li>
      ))}
    </ul>
  );
}
