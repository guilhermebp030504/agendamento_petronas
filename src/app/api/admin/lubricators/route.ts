import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { publishAdminEvent } from "@/lib/events";
import { handle, json, parseBody } from "@/lib/http";
import { lubricatorSchema } from "@/lib/validators";

export const dynamic = "force-dynamic";

export const GET = handle(async () => {
  await requireAdmin();
  const lubricators = await prisma.lubricator.findMany({
    include: { shifts: { orderBy: { weekday: "asc" } } },
    orderBy: [{ active: "desc" }, { name: "asc" }],
  });
  return json({ lubricators });
});

export const POST = handle(async (req: Request) => {
  await requireAdmin();
  const data = await parseBody(req, lubricatorSchema);
  const lubricator = await prisma.lubricator.create({
    data: {
      name: data.name,
      photoUrl: data.photoUrl || null,
      active: data.active,
      shifts: {
        create: data.shifts.map((s) => ({ ...s, breakStart: s.breakStart || null, breakEnd: s.breakEnd || null })),
      },
    },
    include: { shifts: true },
  });
  publishAdminEvent({ type: "schedule.changed" });
  return json({ lubricator }, 201);
});
