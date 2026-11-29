import { useCallback, useEffect, useRef, useState } from "react";
import { loadYouTubeApi, type YouTubePlayer } from "../utils/youtubePlayer";

/** Cuánto se espera antes de asumir que el navegador no dejó arrancar con sonido. */
export const AUTOPLAY_CHECK_MS = 2500;
const PLAYING = 1;
const BUFFERING = 3;

/**
 * La música arranca sola con sonido. Si el navegador lo impide, el video
 * arranca silenciado y el mismo botón permite activar el audio.
 */
export function useInvitationMusic(videoId: string | null) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const player = useRef<YouTubePlayer | null>(null);
  const [muted, setMuted] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!host || !videoId) return;
    let cancelled = false;
    let check: number | undefined;
    const playSilently = (target: YouTubePlayer) => {
      target.mute();
      target.playVideo();
      setMuted(true);
    };
    loadYouTubeApi().then(
      (api) => {
        if (cancelled) return;
        // YouTube reemplaza este nodo por su iframe: React no lo administra.
        const mount = document.createElement("div");
        host.append(mount);
        player.current = new api.Player(mount, {
          videoId,
          width: "100%",
          height: "202",
          host: "https://www.youtube-nocookie.com",
          playerVars: { autoplay: 1, playsinline: 1, rel: 0, loop: 1, playlist: videoId },
          events: {
            onReady: ({ target }) => {
              if (cancelled) return;
              setReady(true);
              target.unMute();
              target.playVideo();
              check = window.setTimeout(() => {
                const state = target.getPlayerState();
                if (state !== PLAYING && state !== BUFFERING) playSilently(target);
              }, AUTOPLAY_CHECK_MS);
            },
            onAutoplayBlocked: ({ target }) => {
              if (!cancelled) playSilently(target);
            },
            onError: () => {
              if (!cancelled) setFailed(true);
            },
          },
        });
      },
      () => {
        if (!cancelled) setFailed(true);
      },
    );
    return () => {
      cancelled = true;
      window.clearTimeout(check);
      player.current?.destroy();
      player.current = null;
      host.replaceChildren();
      setReady(false);
      setFailed(false);
      setMuted(false);
    };
  }, [host, videoId]);

  const toggle = useCallback(() => {
    const current = player.current;
    if (!current) return;
    if (muted) {
      current.unMute();
      current.playVideo();
    } else current.mute();
    setMuted(!muted);
  }, [muted]);

  return { attachPlayer: setHost, muted, ready, failed, toggle };
}
