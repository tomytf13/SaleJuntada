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

  it("presenta como CBU/CVU a un número de 22 dígitos", () => {
    const onCopy = vi.fn().mockResolvedValue(undefined);
    render(<TransferAlias alias="2850590940090418135201" name="Beto" isOwn={false} onCopy={onCopy} />);

    expect(screen.getByText("CBU/CVU de Beto")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Copiar CBU/CVU de Beto: 2850590940090418135201" }));

    expect(onCopy).toHaveBeenCalledWith("2850590940090418135201");
  });

  it.each([
    [null, false, "Beto todavía no cargó su alias o CBU"],
    [null, true, "Todavía no cargaste tu alias o CBU"],
    [undefined, false, "Datos para transferir no disponibles por ahora"],
  ])("sin alias (%s, propio: %s) explica el motivo", (alias, isOwn, message) => {
    render(<TransferAlias alias={alias} name="Beto" isOwn={isOwn} onCopy={vi.fn()} />);

    expect(screen.getByText(message)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
});
