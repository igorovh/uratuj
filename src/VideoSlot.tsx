import { useLayoutEffect, useRef } from "react";
import type { YouTubeClip } from "./youtube";

// Holds the place of the cover; the one YouTube player floats over it, since moving an iframe reloads it.
export function VideoSlot({ clip, className }: { clip: YouTubeClip; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    clip.attach(ref.current);
    return () => clip.attach(null);
  }, [clip]);
  return <div ref={ref} className={`video-slot ${className ?? ""}`} />;
}
