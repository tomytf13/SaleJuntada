/**
 * Alias de quien cobra una transferencia. Se muestra escrito, no escondido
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
        Alias no disponible por ahora
      </p>
    );
  }
  if (!alias) {
    return (
      <p className="transfer-alias-missing">
        {isOwn
          ? "Todavía no cargaste tu alias"
          : `${name} todavía no cargó su alias`}
      </p>
    );
  }
  return (
    <button
      className="transfer-alias"
      type="button"
      onClick={() => void onCopy(alias)}
      aria-label={`Copiar alias de ${name}: ${alias}`}
    >
      <span className="transfer-alias-text">
        <span className="transfer-alias-label">Alias de {name}</span>
        <span className="transfer-alias-value">{alias}</span>
      </span>
      <span className="transfer-alias-action">
        <span aria-hidden="true">⧉</span> Copiar
      </span>
    </button>
  );
}
