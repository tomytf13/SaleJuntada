import { useGatheringDraft } from "../hooks/useGatheringDraft";
import { useState, type FormEvent } from "react";
import { parsePaymentDestination } from "../utils/paymentDestination";

export function PaymentAliasEditor({
  paymentAlias,
  persistsToProfile,
  isSaving,
  onSave,
}: {
  paymentAlias: string | null;
  persistsToProfile: boolean;
  isSaving: boolean;
  onSave(paymentAlias: string): Promise<void>;
}) {
  const [value, setValue] = useGatheringDraft(`payment-alias:${paymentAlias ?? ""}`, paymentAlias ?? "");
  const [error, setError] = useState("");

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = parsePaymentDestination(value);
    if (parsed.error !== undefined) {
      setError(parsed.error);
      return;
    }
    setError("");
    void onSave(parsed.value);
  };

  return (
    <form className="payment-alias-card" onSubmit={submit} noValidate>
      <div className="payment-alias-copy">
        <label htmlFor="payment-alias">Tu alias o CBU/CVU para transferencias</label>

        <div className="payment-alias-controls">
          <input
            id="payment-alias"
            type="text"
            inputMode="text"
            autoComplete="off"
            spellCheck={false}
            autoCapitalize="none"
            // Deja lugar para un CBU pegado con espacios o guiones.
            maxLength={40}
            placeholder="Alias o 22 números"
            value={value}
            onChange={(event) => {
              setValue(event.target.value);
              if (error) setError("");
            }}
            aria-describedby="payment-alias-help"
          />
          <button type="submit" aria-label="Guardar alias o CBU" disabled={isSaving}>
            {isSaving ? "Guardando…" : "Guardar"}
          </button>
          {paymentAlias ? (
            <button
              className="payment-alias-remove"
              type="button"
              disabled={isSaving}
              onClick={() => {
                setValue("");
                setError("");
                void onSave("");
              }}
            >
              Quitar
            </button>
          ) : null}
        </div>
        <small id="payment-alias-help">
          Cargá uno de los dos. Si tenés algo por cobrar, lo ve el grupo de esta juntada.{persistsToProfile && " Se guarda para tus próximas juntadas."}
        </small>
        {error ? (
          <small className="form-error" role="alert">
            {error}
          </small>
        ) : null}
      </div>
    </form>
  );
}
