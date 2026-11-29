import { LockOpen } from "lucide-react";
import { listNames } from "../utils/gatheringHelpers";

type Settlement = {
  allReady?: boolean;
  needsShareConfirmation?: boolean;
  expenses: unknown[];
  pendingReadyParticipants: { name: string }[];
};

/**
 * Se muestra sólo a quien organiza (el servidor lo vuelve a validar) y sólo
 * cuando lo único que traba las transferencias son confirmaciones pendientes.
 */
export function EnableTransfers({
  settlement,
  isBusy,
  onEnable,
}: {
  settlement: Settlement;
  isBusy: boolean;
  onEnable(): void;
}) {
  const pending = settlement.pendingReadyParticipants.map((p) => p.name);
  if (
    settlement.allReady ||
    settlement.needsShareConfirmation ||
    !settlement.expenses.length ||
    !pending.length
  ) {
    return null;
  }
  const confirmAndEnable = () => {
    if (
      window.confirm(
        `Falta la confirmación de ${listNames(pending)}.\n\nSi habilitás las transferencias, damos sus gastos por completos. Si después se carga o cambia un gasto, las cuentas se vuelven a abrir.\n\n¿Habilitar las transferencias ahora?`,
      )
    ) {
      onEnable();
    }
  };
  return (
    <div className="force-transfers">
      <button type="button" onClick={confirmAndEnable} disabled={isBusy}>
        <LockOpen size={18} aria-hidden="true" />
        {isBusy ? "Habilitando…" : "Habilitar transferencias ahora"}
      </button>
      <small>
        Solo quien organiza ve este botón. Usalo si alguien no puede confirmar y
        las cuentas ya están bien.
      </small>
    </div>
  );
}
