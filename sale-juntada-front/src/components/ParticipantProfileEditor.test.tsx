import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ParticipantProfileEditor } from "./ParticipantProfileEditor";
import type { Participant } from "../services/gatheringService";
const mocks = vi.hoisted(() => ({ update: vi.fn(), load: vi.fn(), render: vi.fn(), release: vi.fn() }));
vi.mock("../services/gatheringService", () => ({ gatheringService: { updateAvatar: mocks.update } }));
vi.mock("../utils/gatheringHelpers", async importOriginal => ({ ...await importOriginal<object>(), loadPhoto: mocks.load, renderAvatar: mocks.render }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });
const participant = { id: "p", name: "Sofi", avatarUrl: "emoji:🦆", isOrganizer: false } as Participant;
const photo = "data:image/jpeg;base64,YWJj";
async function pickPhoto() {
  mocks.load.mockResolvedValue({ image: {}, url: "blob:foto", width: 400, height: 300, release: mocks.release });
  mocks.render.mockReturnValue(photo);
  const file = new File(["test"], "foto.png", { type: "image/png" });
  fireEvent.change(screen.getByLabelText(/Elegir de mi fototeca/), { target: { files: [file] } });
  await screen.findByRole("button", { name: "Usar esta foto" });
  return file;
}
const renderEditor = (onSaved = vi.fn()) => {
  render(<ParticipantProfileEditor gatheringId="g" participant={participant} token="my-token" onSaved={onSaved} />);
  return onSaved;
};

it("previews an icon and saves it for all gatherings by default", async () => {
  mocks.update.mockResolvedValue({ avatarUrl: "emoji:🥳" });
  const onSaved = renderEditor();
  fireEvent.click(screen.getByRole("button", { name: "Usar 🥳 como avatar" }));
  expect(screen.getByLabelText("Avatar de Sofi")).toHaveTextContent("🥳");
  fireEvent.click(screen.getByRole("button", { name: "Guardar avatar" }));
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith("emoji:🥳"));
  expect(mocks.update).toHaveBeenCalledWith("g", "p", "my-token", "emoji:🥳", true);
  expect(screen.getByRole("status")).toHaveTextContent("próximas juntadas");
});

it("saves the framed photo in one step, only for this gathering if unchecked", async () => {
  mocks.update.mockResolvedValue({ avatarUrl: photo });
  const onSaved = renderEditor();
  const file = await pickPhoto();
  expect(mocks.load).toHaveBeenCalledWith(file);
  expect(mocks.update).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "Guardar avatar" })).toBeNull();
  fireEvent.click(screen.getByRole("checkbox", { name: "Usarlo en todas mis juntadas" }));
  fireEvent.change(screen.getByRole("slider", { name: "Acercar" }), { target: { value: "2" } });
  fireEvent.click(screen.getByRole("button", { name: "Usar esta foto" }));
  await waitFor(() => expect(onSaved).toHaveBeenCalledWith(photo));
  expect(mocks.render.mock.calls[0][2]).toMatchObject({ zoom: 2 });
  expect(mocks.update).toHaveBeenCalledWith("g", "p", "my-token", photo, false);
  expect(screen.getByRole("status")).toHaveTextContent("el grupo de esta juntada");
  expect(mocks.release).toHaveBeenCalled();
});

it("keeps the framed photo to retry when saving fails", async () => {
  mocks.update.mockRejectedValue(new Error("Sin conexión"));
  const onSaved = renderEditor();
  await pickPhoto();
  fireEvent.click(screen.getByRole("button", { name: "Usar esta foto" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Sin conexión");
  expect(onSaved).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "Usar esta foto" })).toBeEnabled();
});

it("cancelling a picked photo saves nothing", async () => {
  renderEditor();
  await pickPhoto();
  fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(screen.getByLabelText(/Elegir de mi fototeca/)).toBeInTheDocument();
  expect(mocks.update).not.toHaveBeenCalled();
});
