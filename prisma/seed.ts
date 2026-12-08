import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { PrismaClient } from "../src/generated/prisma/client";

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });

const SERVICES = [
  { code: "OIL_CHANGE", name: "Troca de óleo", isDefault: true, sortOrder: 0 },
  { code: "OIL_FILTER", name: "Filtro de óleo", isDefault: false, sortOrder: 1 },
  { code: "FUEL_FILTER", name: "Filtro de combustível", isDefault: false, sortOrder: 2 },
  { code: "AIR_FILTER", name: "Filtro de ar do motor", isDefault: false, sortOrder: 3 },
  { code: "CABIN_FILTER", name: "Filtro de ar-condicionado", isDefault: false, sortOrder: 4 },
];

// 0 = domingo ... 6 = sábado
const STORE_HOURS = [
  { weekday: 0, isOpen: false, openTime: null, closeTime: null },
  { weekday: 1, isOpen: true, openTime: "06:00", closeTime: "22:00" },
  { weekday: 2, isOpen: true, openTime: "06:00", closeTime: "22:00" },
  { weekday: 3, isOpen: true, openTime: "06:00", closeTime: "22:00" },
  { weekday: 4, isOpen: true, openTime: "06:00", closeTime: "22:00" },
  { weekday: 5, isOpen: true, openTime: "06:00", closeTime: "22:00" },
  { weekday: 6, isOpen: true, openTime: "08:00", closeTime: "14:00" },
];

const LUBRICATORS = [
  {
    name: "Carlos Silva",
    photoUrl: "/avatars/carlos.svg",
    weekdayShift: { startTime: "06:00", endTime: "14:00", breakStart: "10:00", breakEnd: "11:00" },
    saturdayShift: { startTime: "08:00", endTime: "14:00", breakStart: null, breakEnd: null },
  },
  {
    name: "Rafael Souza",
    photoUrl: "/avatars/rafael.svg",
    weekdayShift: { startTime: "14:00", endTime: "22:00", breakStart: "18:00", breakEnd: "19:00" },
    saturdayShift: { startTime: "08:00", endTime: "14:00", breakStart: "11:00", breakEnd: "12:00" },
  },
];

async function main() {
  // Admin padrão
  const email = (process.env.ADMIN_SEED_EMAIL ?? "admin@petronas.local").toLowerCase();
  const password = process.env.ADMIN_SEED_PASSWORD ?? "Admin@123";
  const name = process.env.ADMIN_SEED_NAME ?? "Administrador";
  await prisma.admin.upsert({
    where: { email },
    update: {},
    create: { email, name, passwordHash: await bcrypt.hash(password, 12) },
  });

  // Catálogo de serviços
  for (const s of SERVICES) {
    await prisma.service.upsert({ where: { code: s.code }, update: s, create: s });
  }

  // Horário de funcionamento
  for (const h of STORE_HOURS) {
    await prisma.storeHours.upsert({ where: { weekday: h.weekday }, update: h, create: h });
  }

  // Lubrificadores + escalas (idempotente pelo nome)
  for (const l of LUBRICATORS) {
    const existing = await prisma.lubricator.findFirst({ where: { name: l.name } });
    if (existing) continue;
    await prisma.lubricator.create({
      data: {
        name: l.name,
        photoUrl: l.photoUrl,
        active: true,
        shifts: {
          create: [
            ...[1, 2, 3, 4, 5].map((weekday) => ({ weekday, ...l.weekdayShift })),
            { weekday: 6, ...l.saturdayShift },
          ],
        },
      },
    });
  }

  console.log(`✔ Seed concluído. Admin: ${email}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
