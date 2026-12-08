import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // process.env (e não env()) para que `prisma generate` funcione sem banco/.env,
    // ex.: no `npm install` de um clone novo ou no build de CI.
    // Os comandos do Migrate falham com erro claro se a variável estiver vazia.
    url: process.env.DATABASE_URL ?? "",
  },
});
