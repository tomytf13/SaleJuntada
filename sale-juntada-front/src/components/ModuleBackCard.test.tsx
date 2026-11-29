import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { ModuleBackCard } from "./ModuleBackCard";

afterEach(cleanup);

describe("ModuleBackCard", () => {
  it("muestra el nombre y lleva al inicio de la juntada", () => {
    render(<MemoryRouter><ModuleBackCard to="/j/gta-6" title="GTA 6" /></MemoryRouter>);

    const link = screen.getByRole("link", { name: /GTA 6\s*Volver al inicio de la juntada/ });
    expect(link.getAttribute("href")).toBe("/j/gta-6");
    expect(screen.getByText("GTA 6")).toBeTruthy();
    expect(screen.getByText("Volver al inicio de la juntada")).toBeTruthy();
  });
});
