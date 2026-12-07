import { AdminPushSettings } from "../components/AdminPushSettings";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../auth/useAuth";
import { adminService } from "../services/gatheringService";
import "./AdminPage.css";

const labels = {
  accounts: "Cuentas registradas",
  gatherings: "Juntadas creadas",
};
const statuses = {
  OPEN: "Buscando fecha",
  CONFIRMED: "Confirmada",
  CLOSED: "Cerrada",
  CANCELLED: "Cancelada",
};
const number = new Intl.NumberFormat("es-AR");
const date = new Intl.DateTimeFormat("es-AR", { dateStyle: "medium" });

function Dashboard({ token, id }: { token: string; id: string }) {
  const [days, setDays] = useState(30);
  const [kind, setKind] = useState<keyof typeof labels>("accounts");
  const [page, setPage] = useState(1);
  const growth = useQuery({
    queryKey: ["admin-growth", id, days],
    queryFn: () => adminService.growth(days, token),
    gcTime: 0,
    retry: false,
  });
  const activity = useQuery({
    queryKey: ["admin-activity", id, kind, page],
    queryFn: () => adminService.activity(kind, page, token),
    gcTime: 0,
    retry: false,
  });
  return (
    <>
      <section>
        <header>
          <h2>Crecimiento</h2>
          <label>
            Período{" "}
            <select
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
            >
              {[7, 30, 90].map((n) => (
                <option key={n} value={n}>
                  Últimos {n} días
                </option>
              ))}
            </select>
          </label>
        </header>
        {growth.isPending ? (
          <p role="status">Cargando métricas…</p>
        ) : growth.isError ? (
          <p role="alert">
            No pudimos cargar las métricas.{" "}
            <button onClick={() => void growth.refetch()}>Reintentar</button>
          </p>
        ) : (
          <div className="growth-cards">
            {(["accounts", "gatherings"] as const).map((key) => {
              const count = growth.data[key];
              return (
                <article key={key}>
                  <h3>{labels[key]}</h3>
                  <strong>{number.format(count.current)}</strong>
                  <p>En los últimos {days} días</p>
                  <p className="growth-comparison">
                    {number.format(count.previous)} en los {days} días
                    anteriores · {number.format(count.total)} en total
                  </p>
                </article>
              );
            })}
          </div>
        )}
      </section>
      <section>
        <header>
          <h2>Actividad histórica</h2>
          <label>
            Mostrar{" "}
            <select
              value={kind}
              onChange={(e) => {
                setKind(e.target.value as keyof typeof labels);
                setPage(1);
              }}
            >
              <option value="accounts">Cuentas registradas</option>
              <option value="gatherings">Juntadas creadas</option>
            </select>
          </label>
        </header>
        {activity.isPending ? (
          <p role="status">Cargando actividad…</p>
        ) : activity.isError ? (
          <p role="alert">
            No pudimos cargar la actividad.{" "}
            <button onClick={() => void activity.refetch()}>Reintentar</button>
          </p>
        ) : (
          <>
            <ul>
              {activity.data.items.map((row) => (
                <li key={row.id}>
                  <div>
                    <b>{"email" in row ? (row.email ?? row.id) : row.title}</b>
                    {"title" in row && (
                      <small>
                        {row.organizerName} · {statuses[row.status]} ·{" "}
                        {row._count.participants} participantes
                      </small>
                    )}
                  </div>
                  <time dateTime={row.createdAt}>
                    {date.format(new Date(row.createdAt))}
                  </time>
                </li>
              ))}
            </ul>
            {!activity.data.items.length && (
              <p>Sin resultados en esta página.</p>
            )}
            <nav aria-label="Páginas de actividad">
              <button disabled={page === 1} onClick={() => setPage(page - 1)}>
                Anterior
              </button>
              <span>Página {page}</span>
              <button
                disabled={!activity.data.hasMore}
                onClick={() => setPage(page + 1)}
              >
                Siguiente
              </button>
            </nav>
          </>
        )}
      </section>
      <AdminPushSettings token={token} id={id} />
      <Link to="/admin/reportes">Abrir bandeja de bugs e ideas →</Link>
    </>
  );
}

export default function AdminPage() {
  const { user, accessToken, isLoading, signInWithGoogle } = useAuth();
  const [error, setError] = useState(false);
  return (
    <main className="growth-panel">
      <Link to="/">← Sale Juntada</Link>
      <h1>Panel de administración</h1>
      {isLoading ? (
        <p>Cargando cuenta…</p>
      ) : !user || !accessToken ? (
        <button
          onClick={() => void signInWithGoogle().catch(() => setError(true))}
        >
          Ingresar con Google
        </button>
      ) : user.app_metadata?.sale_juntada_super_admin === true ? (
        <Dashboard key={user.id} token={accessToken} id={user.id} />
      ) : (
        <p>Necesitás una cuenta de superadministrador para ver el panel.</p>
      )}
      {error && <p role="alert">No pudimos iniciar sesión.</p>}
    </main>
  );
}
