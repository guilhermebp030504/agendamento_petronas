-- Login do cliente passa a ser por e-mail OU telefone: o telefone precisa ser único.

-- 1) Normaliza telefones existentes: só dígitos, sem o DDI 55.
UPDATE "customers" SET "phone" = regexp_replace("phone", '\D', '', 'g');
UPDATE "customers" SET "phone" = substr("phone", 3)
  WHERE length("phone") IN (12, 13) AND "phone" LIKE '55%';

-- 2) Aborta com mensagem clara se houver telefones duplicados (nada é apagado).
DO $$
DECLARE dup text;
BEGIN
  SELECT string_agg("phone", ', ') INTO dup
  FROM (SELECT "phone" FROM "customers" GROUP BY "phone" HAVING count(*) > 1) d;
  IF dup IS NOT NULL THEN
    RAISE EXCEPTION 'Existem clientes com o mesmo telefone (%). Ajuste os cadastros antes de aplicar esta migration.', dup;
  END IF;
END $$;

-- DropIndex
DROP INDEX "customers_phone_idx";

-- CreateIndex
CREATE UNIQUE INDEX "customers_phone_key" ON "customers"("phone");
