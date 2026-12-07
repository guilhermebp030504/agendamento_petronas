export type { Slot, PublicLubricator, SlotUnavailableReason } from "./availability";
export type { SerializedAppointment } from "./scheduling";

export type CalendarDay = { date: string; isOpen: boolean; availableSlots: number; reason?: string | null };

export type VehicleData = {
  type: "CAR" | "MOTORCYCLE";
  brand: string;
  model: string;
  year: string;
  engine: string;
  fipe?: { brandCode?: string; modelCode?: string; yearCode?: string };
};

export type ServiceItem = { code: string; name: string; isDefault: boolean };
