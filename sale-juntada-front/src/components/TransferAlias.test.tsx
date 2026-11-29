import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TransferAlias } from "./TransferAlias";

afterEach(cleanup);

describe("TransferAlias", () => {
  it("muestra el alias escrito y lo copia con un toque", () => {
    const onCopy = vi.fn().mockResolvedValue(undefined);
    render(<TransferAlias alias="beto.asado" name="Beto" isOwn={false} onCopy={onCopy} />);

    expect(screen.getByText("beto.asado")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Copiar alias de Beto: beto.asado" }));
    expect(onCopy).toHaveBeenCalledWith("beto.asado");
  });

  it.each([
    [null, false, "Beto todavía no cargó su alias"],
    [null, true, "Todavía no cargaste tu alias"],
    [undefined, false, "Alias no disponible por ahora"],
  ])("sin alias (%s, propio: %s) explica el motivo", (alias, isOwn, message) => {
    render(<TransferAlias alias={alias} name="Beto" isOwn={isOwn} onCopy={vi.fn()} />);

    expect(screen.getByText(message)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
