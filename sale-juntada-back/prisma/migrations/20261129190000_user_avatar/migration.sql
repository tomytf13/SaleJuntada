-- Foto o ícono que una cuenta eligió usar en todas sus juntadas.
CREATE TABLE "UserAvatar" (
    "authUserId" TEXT NOT NULL,
    "avatarUrl" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserAvatar_pkey" PRIMARY KEY ("authUserId")
);

-- Contiene fotos de personas: sólo se accede a través de la API. RLS sin
-- políticas niega el acceso directo.
ALTER TABLE "UserAvatar" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "UserAvatar" FROM PUBLIC;
DO $$ DECLARE client_role text; BEGIN
  FOR client_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated') LOOP
    EXECUTE format('REVOKE ALL ON TABLE "UserAvatar" FROM %I', client_role);
  END LOOP;
END $$;
