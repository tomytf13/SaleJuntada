-- Redes sociales de la cuenta: valen para todas las juntadas de esa persona.
CREATE TABLE "UserSocialProfile" (
    "authUserId" TEXT NOT NULL,
    "instagramUsername" TEXT,
    "tiktokUsername" TEXT,
    "facebookUsername" TEXT,
    "whatsappPhone" TEXT,
    "showWhatsapp" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserSocialProfile_pkey" PRIMARY KEY ("authUserId"),
    CONSTRAINT "UserSocialProfile_whatsapp_check" CHECK (NOT "showWhatsapp" OR "whatsappPhone" IS NOT NULL)
);

-- Contiene teléfonos: sólo se accede a través de la API. RLS sin políticas
-- niega el acceso directo.
ALTER TABLE "UserSocialProfile" ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE "UserSocialProfile" FROM PUBLIC;
DO $$ DECLARE client_role text; BEGIN
  FOR client_role IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon','authenticated') LOOP
    EXECUTE format('REVOKE ALL ON TABLE "UserSocialProfile" FROM %I', client_role);
  END LOOP;
END $$;
