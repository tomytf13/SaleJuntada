import { isBankKey, paymentKind } from "../utils/paymentDestination";

/**
 * Alias o CBU/CVU de quien cobra una transferencia. Se muestra escrito, no escondido
 * detrás de un botón: en el celular no hay tooltip y hay que poder leerlo
 * para verificarlo o dictarlo.
 *
 * `alias === undefined` es "todavía no lo tenemos"; `null` es "no lo cargó".
 * Confundirlos le echaría la culpa a alguien por una carga que falló.
 */
export function TransferAlias({
  alias,
  name,
  isOwn,
  onCopy,
}: {
  alias: string | null | undefined;
  name: string;
  isOwn: boolean;
  onCopy(alias: string): Promise<void>;
}) {
  if (alias === undefined) {
    return (
      <p className="transfer-alias-missing">
        Datos para transferir no disponibles por ahora
      </p>
    );
  }
  if (!alias) {
    return (
      <p className="transfer-alias-missing">
        {isOwn
          ? "Todavía no cargaste tu alias o CBU"
          : `${name} todavía no cargó su alias o CBU`}
      </p>
    );
  }
  const kind = paymentKind(alias);
  return (
    <button
      className="transfer-alias"
      type="button"
      onClick={() => void onCopy(alias)}
      aria-label={`Copiar ${kind === "Alias" ? "alias" : kind} de ${name}: ${alias}`}
    >
      <span className="transfer-alias-text">
        <span className="transfer-alias-label">{kind} de {name}</span>
        <span className="transfer-alias-value">
          {isBankKey(alias) ? (
            // Si no entra en un renglón, que corte entre los dos bloques del
            // CBU: así se puede leer y comparar antes de transferir.
            <>
              <span className="transfer-alias-block">{alias.slice(0, 8)}</span>
              <wbr />
              <span className="transfer-alias-block">{alias.slice(8)}</span>
            </>
          ) : (
            alias
          )}
        </span>
      </span>
      <span className="transfer-alias-action">
        <span aria-hidden="true">⧉</span> Copiar
      </span>
    </button>
  );
}
