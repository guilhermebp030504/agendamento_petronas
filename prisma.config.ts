import "dotenv/config";
import { defineConfig } from "prisma/config";

const url = process.env.DATABASE_URL ?? "";

// `prisma generate` não precisa de banco (roda no `npm install` de um clone novo),
// mas os comandos que conectam (migrate, db, studio) precisam: falha cedo com instrução clara.
const needsDatabase = process.argv.some((a) => ["migrate", "db", "studio"].includes(a));
if (!url && needsDatabase) {
  throw new Error(
    "DATABASE_URL não definida. Crie o arquivo .env a partir do exemplo (cp .env.example .env) " +
      "e confira se o PostgreSQL está rodando (npm run db:up).",
  );
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: { url },
});
