import { describe, expect, it } from "vitest";
import { sortTransfersForViewer } from "./transferOrder";

const transfers = [
  { id: "ajena", fromParticipantId: "caro", toParticipantId: "beto" },
  { id: "cobro", fromParticipantId: "beto", toParticipantId: "ana" },
  { id: "pago", fromParticipantId: "ana", toParticipantId: "caro" },
];

describe("sortTransfersForViewer", () => {
  it("pone primero lo que pagás, después lo que cobrás, sin mutar la lista", () => {
    expect(sortTransfersForViewer(transfers, "ana").map(t => t.id)).toEqual(["pago", "cobro", "ajena"]);
    expect(transfers.map(t => t.id)).toEqual(["ajena", "cobro", "pago"]);
  });

  it("sin participante conserva el orden original", () => {
    expect(sortTransfersForViewer(transfers).map(t => t.id)).toEqual(["ajena", "cobro", "pago"]);
  });
});
