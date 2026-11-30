import { useCallback, useEffect, useRef, useState } from "react";
import { loadYouTubeApi, type YouTubePlayer } from "../utils/youtubePlayer";

/** Cuánto se espera antes de asumir que el navegador no dejó arrancar con sonido. */
export const AUTOPLAY_CHECK_MS = 2500;
/** Cuánto se espera para confirmar que el video siguió al activar el sonido. */
export const UNMUTE_CHECK_MS = 800;
/** El botón de sonido decide por sí mismo: su toque no cuenta como "el primero". */
export const MUSIC_TOGGLE_ATTRIBUTE = "data-music-toggle";
const PLAYING = 1;
const BUFFERING = 3;

/**
 * La música arranca sola con sonido. Si el navegador lo impide (lo habitual en
 * celulares hasta que la persona toca la pantalla), el video arranca silenciado
 * y el primer toque en cualquier parte activa el audio. Si después lo silencia,
 * se respeta.
 */
export function useInvitationMusic(videoId: string | null) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const player = useRef<YouTubePlayer | null>(null);
  const [muted, setMuted] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  /** Silenciada por el navegador, no por la persona: el próximo toque la activa. */
  const [waitingForTouch, setWaitingForTouch] = useState(false);
  const verification = useRef<number | undefined>(undefined);
  /** Un solo intento automático: si no alcanza, insistir sólo entrecorta el video. */
  const triedOnTouch = useRef(false);

  const playSilently = useCallback((target: YouTubePlayer) => {
    target.mute();
    target.playVideo();
    setMuted(true);
  }, []);

  const turnSoundOn = useCallback((target: YouTubePlayer) => {
    target.unMute();
    target.playVideo();
    setMuted(false);
    window.clearTimeout(verification.current);
    // Algunos celulares detienen el video al activar el audio: mejor que siga
    // sin sonido a que quede frenado.
    verification.current = window.setTimeout(() => {
      if (player.current !== target) return;
      const state = target.getPlayerState();
      if (state !== PLAYING && state !== BUFFERING) playSilently(target);
    }, UNMUTE_CHECK_MS);
  }, [playSilently]);

  useEffect(() => {
    if (!host || !videoId) return;
    let cancelled = false;
    let check: number | undefined;
    const blocked = (target: YouTubePlayer) => {
      playSilently(target);
      if (!triedOnTouch.current) setWaitingForTouch(true);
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
                if (state !== PLAYING && state !== BUFFERING) blocked(target);
              }, AUTOPLAY_CHECK_MS);
            },
            onAutoplayBlocked: ({ target }) => {
              if (!cancelled) blocked(target);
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
      window.clearTimeout(verification.current);
      player.current?.destroy();
      player.current = null;
      host.replaceChildren();
      setReady(false);
      setFailed(false);
      setMuted(false);
      setWaitingForTouch(false);
      triedOnTouch.current = false;
    };
  }, [host, videoId, playSilently]);

  useEffect(() => {
    if (!waitingForTouch) return;
    const onTouch = (event: Event) => {
      const target = event.target as Element | null;
      if (target?.closest?.(`[${MUSIC_TOGGLE_ATTRIBUTE}]`)) return;
      if (!player.current) return;
      triedOnTouch.current = true;
      setWaitingForTouch(false);
      turnSoundOn(player.current);
    };
    // `pointerup` es un toque de verdad: al deslizar llega `pointercancel`.
    // En iPhone un `click` sobre el fondo no llega a `document`.
    document.addEventListener("pointerup", onTouch, true);
    document.addEventListener("keydown", onTouch, true);
    return () => {
      document.removeEventListener("pointerup", onTouch, true);
      document.removeEventListener("keydown", onTouch, true);
    };
  }, [waitingForTouch, turnSoundOn]);

  const toggle = useCallback(() => {
    const current = player.current;
    if (!current) return;
    // La persona ya decidió con el botón: no se activa sola después.
    triedOnTouch.current = true;
    setWaitingForTouch(false);
    if (muted) turnSoundOn(current);
    else {
      window.clearTimeout(verification.current);
      current.mute();
      setMuted(true);
    }
  }, [muted, turnSoundOn]);

  return { attachPlayer: setHost, muted, ready, failed, toggle };
}
