BEGIN;
CREATE SCHEMA sj_alerts;
REVOKE ALL ON SCHEMA sj_alerts FROM PUBLIC;
CREATE TABLE sj_alerts.recipient (
  owner_id uuid PRIMARY KEY,
  credentials text NOT NULL,
  accounts boolean NOT NULL,
  gatherings boolean NOT NULL
);
CREATE TABLE sj_alerts.delivery (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_id uuid NOT NULL REFERENCES sj_alerts.recipient ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('account', 'gathering')),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  available_at timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 0
);
CREATE INDEX ON sj_alerts.delivery (available_at, id);

-- Auth and public table writers need no access to the private tables.
CREATE FUNCTION sj_alerts.enqueue() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO sj_alerts.delivery(owner_id, kind)
    SELECT owner_id, TG_ARGV[0] FROM sj_alerts.recipient
    WHERE CASE TG_ARGV[0] WHEN 'account' THEN accounts ELSE gatherings END;
  RETURN NEW;
END;
$$;
CREATE TRIGGER sj_new_gathering AFTER INSERT ON public."Gathering"
FOR EACH ROW EXECUTE FUNCTION sj_alerts.enqueue('gathering');
-- Plain PostgreSQL development databases have no Supabase Auth schema.
DO $$
BEGIN
  IF to_regclass('auth.users') IS NOT NULL THEN
    ALTER TABLE sj_alerts.recipient ADD FOREIGN KEY (owner_id) REFERENCES auth.users(id) ON DELETE CASCADE;
    CREATE TRIGGER sj_new_account AFTER INSERT ON auth.users
      FOR EACH ROW WHEN (NEW.is_anonymous IS NOT TRUE AND NEW.deleted_at IS NULL)
      EXECUTE FUNCTION sj_alerts.enqueue('account');
    CREATE TRIGGER sj_converted_account AFTER UPDATE OF is_anonymous ON auth.users
      FOR EACH ROW WHEN (OLD.is_anonymous IS TRUE AND NEW.is_anonymous IS FALSE AND NEW.deleted_at IS NULL)
      EXECUTE FUNCTION sj_alerts.enqueue('account');
  END IF;
END;
$$;
CREATE FUNCTION sj_alerts.drop_disabled() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  DELETE FROM sj_alerts.delivery WHERE owner_id=NEW.owner_id
    AND ((kind='account' AND NOT NEW.accounts) OR (kind='gathering' AND NOT NEW.gatherings));
  RETURN NEW;
END;
$$;
CREATE TRIGGER sj_disable_alerts AFTER UPDATE OF accounts, gatherings ON sj_alerts.recipient
FOR EACH ROW EXECUTE FUNCTION sj_alerts.drop_disabled();
REVOKE ALL ON FUNCTION sj_alerts.drop_disabled() FROM PUBLIC;
REVOKE ALL ON FUNCTION sj_alerts.enqueue() FROM PUBLIC;
COMMIT;
