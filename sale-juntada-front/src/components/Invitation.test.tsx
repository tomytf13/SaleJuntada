import "@testing-library/jest-dom/vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AUTOPLAY_CHECK_MS, UNMUTE_CHECK_MS } from "../hooks/useInvitationMusic";
import type { Gathering } from "../services/gatheringService";
import { youTubeVideoId } from "../utils/youtube";
import type { YouTubeApi } from "../utils/youtubePlayer";
import { GatheringHero } from "./GatheringHero";
import { InvitationAnswer } from "./InvitationAnswer";

const service = vi.hoisted(() => ({ declineStatus: vi.fn(), decline: vi.fn(), withdrawDecline: vi.fn(), personalize: vi.fn() }));
vi.mock("../services/invitationService", () => ({ invitationService: service }));

const gathering = { id: "g", slug: "gta", title: "GTA 6", status: "OPEN", participants: [], participantCount: 1, musicVideoId: "dQw4w9WgXcQ", coverImage: "data:image/jpeg;base64,QUJD" } as unknown as Gathering;

let events: ConstructorParameters<YouTubeApi["Player"]>[1]["events"];
const player = { playVideo: vi.fn(), mute: vi.fn(), unMute: vi.fn(), destroy: vi.fn(), getPlayerState: vi.fn(() => 1) };
const created = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  window.sessionStorage.clear();
  service.declineStatus.mockResolvedValue({ declined: false });
  window.YT = { Player: function (_element: HTMLElement, options: { events: typeof events }) { events = options.events; created(options); return player; } as unknown as YouTubeApi["Player"] };
});
afterEach(() => { cleanup(); vi.useRealTimers(); delete window.YT; });

const hero = (playMusic: boolean, extra: Partial<Gathering> = {}) =>
  render(<MemoryRouter><GatheringHero gathering={{ ...gathering, ...extra }} onShare={() => {}} playMusic={playMusic} /></MemoryRouter>);
const ready = () => act(async () => { events.onReady({ target: player }); });

describe("música de la invitación", () => {
  it("arranca sola con sonido y sólo ofrece silenciar", async () => {
    vi.useFakeTimers();
    const view = hero(true);
    await act(async () => {});
    expect(created.mock.calls[0][0]).toMatchObject({ videoId: "dQw4w9WgXcQ", host: "https://www.youtube-nocookie.com", playerVars: { autoplay: 1, playsinline: 1 } });
    await ready();
    await act(async () => { vi.advanceTimersByTime(AUTOPLAY_CHECK_MS); });
    expect(player.unMute).toHaveBeenCalled();
    expect(player.mute).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Silenciar la música" }));
    expect(player.mute).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Activar el sonido" })).toBeInTheDocument();
    view.unmount();
    expect(player.destroy).toHaveBeenCalled();
  });

  it.each(["aviso del navegador", "video que no arranca"])("si se bloquea (%s) sigue silenciada y se activa con un toque", async (how) => {
    vi.useFakeTimers();
    hero(true);
    await act(async () => {});
    await ready();
    if (how === "aviso del navegador") await act(async () => { events.onAutoplayBlocked({ target: player }); });
    else { player.getPlayerState.mockReturnValueOnce(-1); await act(async () => { vi.advanceTimersByTime(AUTOPLAY_CHECK_MS); }); }
    expect(player.mute).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Activar el sonido" }));
    expect(screen.getByRole("button", { name: "Silenciar la música" })).toBeInTheDocument();
  });

  const blockedInvitation = async () => {
    vi.useFakeTimers();
    hero(true);
    await act(async () => {});
    await ready();
    await act(async () => { events.onAutoplayBlocked({ target: player }); });
    player.unMute.mockClear();
    player.mute.mockClear();
  };
  const touch = (element: Element = document.body) => act(async () => { fireEvent.pointerUp(element); });

  it("si el celular bloquea el audio, el primer toque en cualquier parte lo activa", async () => {
    await blockedInvitation();
    await touch(screen.getByRole("heading", { name: "GTA 6" }));
    expect(player.unMute).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Silenciar la música" })).toBeInTheDocument();
    await act(async () => { vi.advanceTimersByTime(UNMUTE_CHECK_MS); });
    expect(player.mute).not.toHaveBeenCalled();
    // Si después la silencia, ningún otro toque la vuelve a activar.
    fireEvent.click(screen.getByRole("button", { name: "Silenciar la música" }));
    await touch();
    expect(player.unMute).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Activar el sonido" })).toBeInTheDocument();
  });

  it("tocar el botón de sonido no la activa y la silencia a la vez", async () => {
    await blockedInvitation();
    const button = screen.getByRole("button", { name: "Activar el sonido" });
    await touch(button);
    expect(player.unMute).not.toHaveBeenCalled();
    fireEvent.click(button);
    expect(player.unMute).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Silenciar la música" })).toBeInTheDocument();
    await touch();
    expect(player.unMute).toHaveBeenCalledTimes(1);
  });

  it("si el celular frena el video al activar el audio, sigue sin sonido", async () => {
    await blockedInvitation();
    player.getPlayerState.mockReturnValueOnce(2);
    await touch();
    await act(async () => { vi.advanceTimersByTime(UNMUTE_CHECK_MS); });
    expect(player.mute).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Activar el sonido" })).toBeInTheDocument();
  });

  it("intenta una sola vez: si el celular vuelve a bloquear, no entrecorta el video en cada toque", async () => {
    await blockedInvitation();
    await touch();
    await act(async () => { events.onAutoplayBlocked({ target: player }); });
    await touch();
    await touch();
    expect(player.unMute).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Activar el sonido" })).toBeInTheDocument();
  });

  it("no carga YouTube fuera de la invitación, sin música o con la juntada terminada", async () => {
    hero(false);
    hero(true, { musicVideoId: null });
    hero(true, { status: "CLOSED" });
    await act(async () => {});
    expect(created).not.toHaveBeenCalled();
  });

  it("muestra la portada junto al nombre", () => {
    const view = hero(false);
    expect(view.container.querySelector("img.invite-cover")).toHaveAttribute("src", gathering.coverImage!);
  });

  it("rechaza enlaces que no son de YouTube", () => {
    expect(youTubeVideoId("https://youtu.be/dQw4w9WgXcQ")).toBe("dQw4w9WgXcQ");
    expect(youTubeVideoId("https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ")).toBeNull();
  });
});

describe("No puedo ir", () => {
  const renderAnswer = () => render(<InvitationAnswer slug="gta" name="Nico"><button type="button">Aceptar invitación</button></InvitationAnswer>);

  it("muestra los dos botones, pide confirmación y deja cambiar de idea", async () => {
    service.decline.mockResolvedValue({ declined: true });
    service.withdrawDecline.mockResolvedValue({ declined: false });
    renderAnswer();
    expect(screen.getByRole("button", { name: "Aceptar invitación" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "No puedo ir" }));
    expect(service.decline).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Sí, avisar" }));
    expect(await screen.findByRole("button", { name: "Cambié de idea" })).toBeInTheDocument();
    expect(service.decline).toHaveBeenCalledWith("gta", "Nico");
    expect(screen.queryByRole("button", { name: "Aceptar invitación" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cambié de idea" }));
    expect(await screen.findByRole("button", { name: "Aceptar invitación" })).toBeInTheDocument();
  });

  it("recuerda un aviso anterior y retoma el que quedó antes de ingresar", async () => {
    service.declineStatus.mockResolvedValue({ declined: true });
    renderAnswer();
    expect(await screen.findByRole("button", { name: "Cambié de idea" })).toBeInTheDocument();
    cleanup();
    service.declineStatus.mockResolvedValue({ declined: false });
    window.sessionStorage.setItem("sale-juntada:decline:gta", "1");
    renderAnswer();
    expect(screen.getByRole("button", { name: "Sí, avisar" })).toBeInTheDocument();
  });

  it("no da por avisado si falla", async () => {
    service.decline.mockRejectedValue(new Error("Sin conexión"));
    renderAnswer();
    fireEvent.click(screen.getByRole("button", { name: "No puedo ir" }));
    fireEvent.click(screen.getByRole("button", { name: "Sí, avisar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Sin conexión");
    await waitFor(() => expect(screen.getByRole("button", { name: "Sí, avisar" })).toBeEnabled());
  });
});
