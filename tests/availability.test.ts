import { describe, expect, it } from "vitest";
import {
  computeDaySlots,
  isOnDuty,
  pickLubricator,
  slotStartsForHours,
  type ActiveBooking,
  type LubricatorLike,
} from "@/lib/availability";
import { storeLocalToUtc, weekdayOf } from "@/lib/time";

const DATE = "2026-12-14"; // segunda-feira
const WEEKDAY = weekdayOf(DATE);

const weekdayHours = { isOpen: true, openTime: "06:00", closeTime: "22:00" };

const carlos: LubricatorLike = {
  id: "carlos",
  name: "Carlos",
  photoUrl: null,
  active: true,
  shifts: [{ weekday: 1, startTime: "06:00", endTime: "14:00", breakStart: "10:00", breakEnd: "11:00" }],
};
const rafael: LubricatorLike = {
  id: "rafael",
  name: "Rafael",
  photoUrl: null,
  active: true,
  shifts: [{ weekday: 1, startTime: "06:00", endTime: "22:00", breakStart: "18:00", breakEnd: "19:00" }],
};
const bruno: LubricatorLike = {
  id: "bruno",
  name: "Bruno",
  photoUrl: null,
  active: true,
  shifts: [{ weekday: 1, startTime: "06:00", endTime: "22:00", breakStart: null, breakEnd: null }],
};

const longAgo = new Date("2026-12-01T00:00:00Z");
const at = (h: number) => storeLocalToUtc(DATE, h);
const slot = (slots: ReturnType<typeof computeDaySlots>, time: string) => slots.find((s) => s.time === time)!;

function run(opts: Partial<Parameters<typeof computeDaySlots>[0]> = {}) {
  return computeDaySlots({
    date: DATE,
    weekday: WEEKDAY,
    hours: weekdayHours,
    lubricators: [carlos, rafael],
    bookings: [],
    now: longAgo,
    minLeadMinutes: 240,
    ...opts,
  });
}

describe("slotStartsForHours", () => {
  it("seg–sex 06:00–22:00 gera 16 slots, último às 21:00", () => {
    const slots = slotStartsForHours(weekdayHours);
    expect(slots).toHaveLength(16);
    expect(slots[0]).toBe(6 * 60);
    expect(slots.at(-1)).toBe(21 * 60);
  });
  it("loja fechada não gera slots", () => {
    expect(slotStartsForHours({ isOpen: false, openTime: null, closeTime: null })).toEqual([]);
  });
  it("abertura em hora quebrada arredonda para a próxima hora cheia", () => {
    expect(slotStartsForHours({ isOpen: true, openTime: "08:30", closeTime: "11:00" })).toEqual([540, 600]);
  });
});

describe("isOnDuty", () => {
  const s = carlos.shifts[0];
  it("dentro do turno", () => expect(isOnDuty(s, 6 * 60, 7 * 60)).toBe(true));
  it("no intervalo de almoço", () => expect(isOnDuty(s, 10 * 60, 11 * 60)).toBe(false));
  it("após o fim do turno", () => expect(isOnDuty(s, 14 * 60, 15 * 60)).toBe(false));
  it("última hora do turno", () => expect(isOnDuty(s, 13 * 60, 14 * 60)).toBe(true));
});

describe("computeDaySlots", () => {
  it("capacidade 2 quando dois lubrificadores estão em turno", () => {
    const s = slot(run(), "07:00");
    expect(s.available).toBe(true);
    expect(s.capacity).toBe(2);
    expect(s.freeLubricators.map((l) => l.id).sort()).toEqual(["carlos", "rafael"]);
  });

  it("capacidade cai para 1 durante o intervalo de um lubrificador", () => {
    const s = slot(run(), "10:00");
    expect(s.capacity).toBe(1);
    expect(s.freeLubricators.map((l) => l.id)).toEqual(["rafael"]);
  });

  it("sem ninguém em turno => NO_STAFF", () => {
    const s = slot(run({ lubricators: [carlos] }), "15:00");
    expect(s.available).toBe(false);
    expect(s.reason).toBe("NO_STAFF");
  });

  it("limita a 2 simultâneos mesmo com 3 lubrificadores", () => {
    const bookings: ActiveBooking[] = [
      { id: "a", lubricatorId: "carlos", startsAt: at(7) },
      { id: "b", lubricatorId: "rafael", startsAt: at(7) },
    ];
    const s = slot(run({ lubricators: [carlos, rafael, bruno], bookings }), "07:00");
    expect(s.capacity).toBe(2);
    expect(s.available).toBe(false);
    expect(s.reason).toBe("FULL");
  });

  it("um agendamento ocupa o lubrificador e deixa o outro livre", () => {
    const s = slot(run({ bookings: [{ id: "a", lubricatorId: "carlos", startsAt: at(8) }] }), "08:00");
    expect(s.available).toBe(true);
    expect(s.remaining).toBe(1);
    expect(s.freeLubricators.map((l) => l.id)).toEqual(["rafael"]);
  });

  it("bloqueio do horário inteiro => BLOCKED", () => {
    const s = slot(run({ bookings: [{ id: "x", lubricatorId: null, startsAt: at(9) }] }), "09:00");
    expect(s.available).toBe(false);
    expect(s.reason).toBe("BLOCKED");
  });

  it("carência de 4h para o cliente", () => {
    const now = storeLocalToUtc(DATE, 7, 30);
    const slots = run({ now });
    expect(slot(slots, "07:00").reason).toBe("PAST");
    expect(slot(slots, "11:00").reason).toBe("LEAD_TIME");
    expect(slot(slots, "12:00").available).toBe(true); // 07:30 + 4h = 11:30
  });

  it("painel ignora a carência (minLead = 0)", () => {
    const now = storeLocalToUtc(DATE, 7, 30);
    const slots = run({ now, minLeadMinutes: 0 });
    expect(slot(slots, "08:00").available).toBe(true);
    expect(slot(slots, "07:00").reason).toBe("PAST");
  });

  it("excludeAppointmentId libera o próprio horário na remarcação", () => {
    const bookings: ActiveBooking[] = [
      { id: "mine", lubricatorId: "rafael", startsAt: at(15) },
    ];
    expect(slot(run({ lubricators: [rafael], bookings }), "15:00").available).toBe(false);
    expect(slot(run({ lubricators: [rafael], bookings, excludeAppointmentId: "mine" }), "15:00").available).toBe(true);
  });

  it("lubrificador inativo não conta", () => {
    const s = slot(run({ lubricators: [{ ...carlos, active: false }] }), "07:00");
    expect(s.reason).toBe("NO_STAFF");
  });
});

describe("pickLubricator", () => {
  it("escolhe o menos carregado no dia", () => {
    const free = [
      { id: "carlos", name: "Carlos", photoUrl: null },
      { id: "rafael", name: "Rafael", photoUrl: null },
    ];
    const bookings: ActiveBooking[] = [
      { id: "1", lubricatorId: "carlos", startsAt: at(6) },
      { id: "2", lubricatorId: "carlos", startsAt: at(7) },
      { id: "3", lubricatorId: "rafael", startsAt: at(6) },
    ];
    expect(pickLubricator(free, bookings)?.id).toBe("rafael");
  });
});
