import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import { AttendanceSummary } from "./AttendanceSummary";
import { SocialProfileEditor } from "./SocialProfileEditor";
import type { Gathering, Participant } from "../services/gatheringService";
import { socialLinks } from "../utils/socialLinks";
const mocks = vi.hoisted(() => ({ birthday: vi.fn(), get: vi.fn(), save: vi.fn() }));
vi.mock("../services/gatheringService", () => ({ gatheringService: { updateBirthday: mocks.birthday } }));
vi.mock("../services/socialService", () => ({ socialService: { get: mocks.get, save: mocks.save } }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });
const participant = { id: "p", name: "Sofi", isOrganizer: true, availabilities: [], instagramUsername: "sofi.test", isBirthdayPerson: true } as unknown as Participant;
const gathering = { id: "g", slug: "cumple", status: "OPEN", participants: [participant, { ...participant, id: "other", name: "Luca", isOrganizer: false }] } as Gathering;
it("shows several birthday people and group Instagram links", () => {
  render(<MemoryRouter><AttendanceSummary gathering={gathering} viewerId="other" token="token" /></MemoryRouter>);
  expect(screen.getAllByText("¡Festejamos su cumple!")).toHaveLength(2);
  expect(screen.getByRole("link", { name: "Instagram de Sofi" })).toHaveAttribute("href", "https://www.instagram.com/sofi.test/");
  expect(screen.queryByRole("button", { name: /como cumpleañero/ })).not.toBeInTheDocument();
});
it("lets the organizer unmark a birthday person after the server confirms", async () => {
  mocks.birthday.mockResolvedValue({ id: "other", isBirthdayPerson: false });
  const updated = vi.fn();
  render(<MemoryRouter><AttendanceSummary gathering={gathering} viewerId="p" token="token" onBirthdayUpdated={updated} /></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: "Desmarcar a Luca como cumpleañero" }));
  await waitFor(() => expect(updated).toHaveBeenCalledWith("other", false));
  expect(mocks.birthday).toHaveBeenCalledWith("g", "p", "token", "other", false);
});
it("preserves the birthday marker if saving fails", async () => {
  mocks.birthday.mockRejectedValue(new Error("Sin conexión"));
  const updated = vi.fn();
  render(<MemoryRouter><AttendanceSummary gathering={gathering} viewerId="p" token="token" onBirthdayUpdated={updated} /></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: "Desmarcar a Luca como cumpleañero" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Sin conexión");
  expect(updated).not.toHaveBeenCalled();
});
it("shows one safe link per network, and only for loaded networks", () => {
  const social = { ...participant, tiktokUsername: "sofi.baila", facebookUsername: "sofi.perez", whatsappPhone: "+5493815551234" };
  const nobody = { ...participant, id: "other", name: "Luca", instagramUsername: null, facebookUsername: "https://evil.example" };
  render(<MemoryRouter><AttendanceSummary gathering={{ ...gathering, participants: [social, nobody] }} viewerId="other" token="token" /></MemoryRouter>);
  expect(screen.getByRole("link", { name: "TikTok de Sofi" })).toHaveAttribute("href", "https://www.tiktok.com/@sofi.baila");
  expect(screen.getByRole("link", { name: "Facebook de Sofi" })).toHaveAttribute("href", "https://www.facebook.com/sofi.perez");
  expect(screen.getByRole("link", { name: "WhatsApp de Sofi" })).toHaveAttribute("href", "https://wa.me/5493815551234");
  expect(screen.getByRole("link", { name: "WhatsApp de Sofi" })).toHaveAttribute("rel", "noopener noreferrer");
  expect(screen.queryByRole("link", { name: /de Luca$/ })).not.toBeInTheDocument();
});

const stored = { instagramUsername: "sofi.test", tiktokUsername: null, facebookUsername: null, whatsappPhone: null, showWhatsapp: false };
const renderEditor = (onSaved = vi.fn()) => {
  render(<SocialProfileEditor gatheringId="g" participantId="p" token="token" onSaved={onSaved} />);
  return onSaved;
};

it("keeps WhatsApp off until the person turns it on", async () => {
  mocks.get.mockResolvedValue(stored);
  mocks.save.mockImplementation((_g, _p, _t, input) => Promise.resolve({ ...input, instagramUsername: null }));
  const saved = renderEditor();
  fireEvent.change(await screen.findByLabelText("Instagram"), { target: { value: "" } });
  fireEvent.change(screen.getByLabelText("WhatsApp"), { target: { value: "+54 9 381 555 1234" } });
  expect(screen.getByRole("checkbox", { name: "Mostrar mi WhatsApp al grupo" })).not.toBeChecked();
  fireEvent.click(screen.getByRole("button", { name: "Guardar mis redes" }));
  await waitFor(() => expect(saved).toHaveBeenCalled());
  expect(mocks.save).toHaveBeenCalledWith("g", "p", "token", { instagramUsername: "", tiktokUsername: "", facebookUsername: "", whatsappPhone: "+5493815551234", showWhatsapp: false });
});

it("uses the chosen country, without assuming one", async () => {
  mocks.get.mockResolvedValue(stored);
  mocks.save.mockImplementation((_g, _p, _t, input) => Promise.resolve(input));
  renderEditor();
  const country = await screen.findByRole("combobox", { name: "País de tu WhatsApp" });
  expect(country).toHaveValue("");
  fireEvent.change(screen.getByLabelText("WhatsApp"), { target: { value: "612 345 678" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar mis redes" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Elegí el país");
  expect(mocks.save).not.toHaveBeenCalled();
  fireEvent.change(country, { target: { value: "ES" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar mis redes" }));
  await waitFor(() => expect(mocks.save).toHaveBeenCalled());
  expect(mocks.save.mock.calls[0][3].whatsappPhone).toBe("+34612345678");
  expect(country).toHaveValue("ES");
});

it("shows a saved number's country and applies a newly chosen one", async () => {
  mocks.get.mockResolvedValue({ ...stored, whatsappPhone: "+34612345678" });
  renderEditor();
  const country = await screen.findByRole("combobox", { name: "País de tu WhatsApp" });
  expect(country).toHaveValue("ES");
  fireEvent.change(country, { target: { value: "FR" } });
  expect(country).toHaveValue("FR");
  expect(screen.getByLabelText("WhatsApp")).toHaveValue("612345678");
});

it("asks for a number before showing WhatsApp", async () => {
  mocks.get.mockResolvedValue(stored);
  renderEditor();
  fireEvent.click(await screen.findByRole("checkbox", { name: "Mostrar mi WhatsApp al grupo" }));
  fireEvent.click(screen.getByRole("button", { name: "Guardar mis redes" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Escribí tu número");
  expect(mocks.save).not.toHaveBeenCalled();
});

it("never offers an empty form that would erase stored networks", async () => {
  mocks.get.mockRejectedValueOnce(new Error("offline")).mockResolvedValue(stored);
  renderEditor();
  expect(await screen.findByRole("alert")).toHaveTextContent("No pudimos cargar tus redes");
  expect(screen.queryByRole("button", { name: "Guardar mis redes" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
  expect(await screen.findByLabelText("Instagram")).toHaveValue("sofi.test");
});

it("turns a pasted profile link into the username before saving", async () => {
  mocks.get.mockResolvedValue(stored);
  mocks.save.mockResolvedValue(stored);
  renderEditor();
  const instagram = await screen.findByLabelText("Instagram");
  fireEvent.paste(instagram, { clipboardData: { getData: () => "https://www.instagram.com/mate.amargo/?igsh=abc" } });
  expect(instagram).toHaveValue("mate.amargo");
  const tiktok = screen.getByLabelText("TikTok");
  fireEvent.change(tiktok, { target: { value: "https://www.tiktok.com/@mate.baila?lang=es" } });
  fireEvent.blur(tiktok);
  expect(tiktok).toHaveValue("mate.baila");
  fireEvent.change(screen.getByLabelText("Facebook"), { target: { value: "https://www.facebook.com/profile.php?id=100012345678901" } });
  fireEvent.click(screen.getByRole("button", { name: "Guardar mis redes" }));
  await waitFor(() => expect(mocks.save).toHaveBeenCalled());
  expect(mocks.save.mock.calls[0][3]).toMatchObject({ instagramUsername: "mate.amargo", tiktokUsername: "mate.baila", facebookUsername: "100012345678901" });
});

it("explains a link that is not a profile and does not save it", async () => {
  mocks.get.mockResolvedValue(stored);
  renderEditor();
  const instagram = await screen.findByLabelText("Instagram");
  fireEvent.change(instagram, { target: { value: "https://www.instagram.com/p/C1abc/" } });
  fireEvent.blur(instagram);
  expect(screen.getByRole("alert")).toHaveTextContent("no es el de un perfil");
  expect(instagram).toHaveValue("https://www.instagram.com/p/C1abc/");
  fireEvent.click(screen.getByRole("button", { name: "Guardar mis redes" }));
  expect(mocks.save).not.toHaveBeenCalled();
  fireEvent.change(instagram, { target: { value: "@mate.amargo" } });
  fireEvent.blur(instagram);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(instagram).toHaveValue("mate.amargo");
});

it("links a numeric Facebook profile to its profile page", () => {
  expect(socialLinks({ facebookUsername: "100012345678901" })[0].href).toBe("https://www.facebook.com/profile.php?id=100012345678901");
});
