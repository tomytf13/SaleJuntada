import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PaymentAliasEditor } from "./PaymentAliasEditor";

afterEach(cleanup);

describe("PaymentAliasEditor", () => {
  it("normaliza y guarda un alias válido", async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <PaymentAliasEditor
        paymentAlias={null}
        persistsToProfile
        isSaving={false}
        onSave={onSave}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Tu alias o CBU/i), {
      target: { value: "  MATE.Asado-26  " },
    });
    fireEvent.click(screen.getByRole("button", { name: /Guardar alias/i }));

    await waitFor(() => expect(onSave).toHaveBeenCalledWith("mate.asado-26"));
  });

  it.each([
    ["2850590940090418135201", "2850590940090418135201"],
    [" 28505909-40090418135201 ", "2850590940090418135201"],
    ["0000003100000000000017", "0000003100000000000017"],
    ["0170099220000067797370", "0170099220000067797370"],
  ])("guarda un CBU o CVU escrito como %j", (input, expected) => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <PaymentAliasEditor paymentAlias={null} persistsToProfile isSaving={false} onSave={onSave} />,
    );

    fireEvent.change(screen.getByLabelText(/Tu alias o CBU/i), {
      target: { value: input },
    });
    fireEvent.click(screen.getByRole("button", { name: /Guardar alias o CBU/i }));

    expect(onSave).toHaveBeenCalledWith(expected);
  });

  it.each([
    ["2850590940090418135202", /no es válido/],
    ["28505909400904181352", /escribiste 20/],
  ])("no envía el CBU erróneo %s", (input, message) => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <PaymentAliasEditor paymentAlias={null} persistsToProfile isSaving={false} onSave={onSave} />,
    );

    fireEvent.change(screen.getByLabelText(/Tu alias o CBU/i), {
      target: { value: input },
    });
    fireEvent.submit(screen.getByLabelText(/Tu alias o CBU/i).closest("form")!);

    expect(screen.getByRole("alert").textContent).toMatch(message);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("explica el formato sin enviar un alias inválido", () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    render(
      <PaymentAliasEditor
        paymentAlias={null}
        persistsToProfile={false}
        isSaving={false}
        onSave={onSave}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Tu alias o CBU/i), {
      target: { value: "corto" },
    });
    fireEvent.submit(screen.getByLabelText(/Tu alias o CBU/i).closest("form")!);

    expect(screen.getByRole("alert").textContent).toMatch(/alias de 6 a 20/);
    expect(onSave).not.toHaveBeenCalled();
  });
});
