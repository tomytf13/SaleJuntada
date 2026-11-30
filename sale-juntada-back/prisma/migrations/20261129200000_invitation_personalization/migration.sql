-- Portada y música de la juntada. Del video sólo se guarda el identificador.
ALTER TABLE "Gathering" ADD COLUMN "coverImage" TEXT;
ALTER TABLE "Gathering" ADD COLUMN "musicVideoId" VARCHAR(11);

-- Quien avisa que no puede ir no se suma al grupo: así no cuenta para la
-- división de gastos, el cupo ni la búsqueda de fecha.
CREATE TABLE "InvitationDecline" (
    "gatheringId" TEXT NOT NULL,
    "authUserId" TEXT NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "InvitationDecline_pkey" PRIMARY KEY ("gatheringId","authUserId")
);
CREATE INDEX "InvitationDecline_authUserId_idx" ON "InvitationDecline"("authUserId");
ALTER TABLE "InvitationDecline" ADD CONSTRAINT "InvitationDecline_gatheringId_fkey" FOREIGN KEY ("gatheringId") REFERENCES "Gathering"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Sólo se accede a través de la API. RLS sin políticas niega el acceso directo.
ALTER TABLE "InvitationDecline" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "InvitationDecline" FROM PUBLIC;
DO $$ DECLARE client_role text; BEGIN
  FOR client_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated') LOOP
    EXECUTE format('REVOKE ALL ON TABLE "InvitationDecline" FROM %I', client_role);
  END LOOP;
END $$;
