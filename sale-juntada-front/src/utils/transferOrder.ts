type Parties = { fromParticipantId: string; toParticipantId: string };

/** Primero lo que tenés que pagar, después lo que cobrás, después el resto. */
export function sortTransfersForViewer<T extends Parties>(transfers: T[], viewerId?: string) {
  const rank = (transfer: T) => {
    if (viewerId && transfer.fromParticipantId === viewerId) return 0;
    if (viewerId && transfer.toParticipantId === viewerId) return 1;
    return 2;
  };
  return [...transfers].sort((a, b) => rank(a) - rank(b));
}
