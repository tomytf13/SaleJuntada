import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EnableTransfers } from "./EnableTransfers";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const blocked = {
  allReady: false,
  needsShareConfirmation: false,
  expenses: [{}],
  pendingReadyParticipants: [{ name: "Beto" }],
};
const button = () => screen.queryByRole("button", { name: "Habilitar transferencias ahora" });

describe("EnableTransfers", () => {
  it("avisa quién falta y sólo habilita si se confirma", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    const onEnable = vi.fn();
    render(<EnableTransfers settlement={blocked} isBusy={false} onEnable={onEnable} />);

    fireEvent.click(button()!);
    expect(confirm.mock.calls[0][0]).toContain("Beto");
    expect(onEnable).not.toHaveBeenCalled();

    fireEvent.click(button()!);
    expect(onEnable).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["ya están habilitadas", { allReady: true }],
    ["faltan confirmar las partes", { needsShareConfirmation: true }],
    ["no hay gastos", { expenses: [] }],
    ["no falta nadie", { pendingReadyParticipants: [] }],
  ])("no aparece si %s", (_, change) => {
    render(<EnableTransfers settlement={{ ...blocked, ...change }} isBusy={false} onEnable={vi.fn()} />);
    expect(button()).toBeNull();
  });
});
