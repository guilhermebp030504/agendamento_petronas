-- CreateEnum
CREATE TYPE "AppointmentType" AS ENUM ('ONLINE', 'MANUAL_BLOCK');

-- CreateEnum
CREATE TYPE "AppointmentStatus" AS ENUM ('SCHEDULED', 'COMPLETED', 'CANCELED');

-- CreateEnum
CREATE TYPE "VehicleType" AS ENUM ('CAR', 'MOTORCYCLE');

-- CreateTable
CREATE TABLE "admins" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "admins_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customers" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "customers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lubricators" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "photo_url" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "lubricators_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lubricator_shifts" (
    "id" UUID NOT NULL,
    "lubricator_id" UUID NOT NULL,
    "weekday" SMALLINT NOT NULL,
    "start_time" VARCHAR(5) NOT NULL,
    "end_time" VARCHAR(5) NOT NULL,
    "break_start" VARCHAR(5),
    "break_end" VARCHAR(5),

    CONSTRAINT "lubricator_shifts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "store_hours" (
    "weekday" SMALLINT NOT NULL,
    "is_open" BOOLEAN NOT NULL DEFAULT true,
    "open_time" VARCHAR(5),
    "close_time" VARCHAR(5),

    CONSTRAINT "store_hours_pkey" PRIMARY KEY ("weekday")
);

-- CreateTable
CREATE TABLE "store_hour_exceptions" (
    "date" DATE NOT NULL,
    "is_open" BOOLEAN NOT NULL DEFAULT false,
    "open_time" VARCHAR(5),
    "close_time" VARCHAR(5),
    "reason" TEXT,

    CONSTRAINT "store_hour_exceptions_pkey" PRIMARY KEY ("date")
);

-- CreateTable
CREATE TABLE "services" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "services_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointments" (
    "id" UUID NOT NULL,
    "customer_id" UUID,
    "lubricator_id" UUID,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "type" "AppointmentType" NOT NULL DEFAULT 'ONLINE',
    "status" "AppointmentStatus" NOT NULL DEFAULT 'SCHEDULED',
    "vehicle_type" "VehicleType",
    "vehicle_brand" TEXT,
    "vehicle_model" TEXT,
    "vehicle_year" INTEGER,
    "vehicle_engine" TEXT,
    "fipe_codes" JSONB,
    "prefers_petronas" BOOLEAN NOT NULL DEFAULT false,
    "wants_quote" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "walk_in_name" TEXT,
    "walk_in_phone" TEXT,
    "recorded_km" INTEGER,
    "completed_at" TIMESTAMPTZ(3),
    "canceled_at" TIMESTAMPTZ(3),
    "created_by_admin_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "appointments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointment_services" (
    "appointment_id" UUID NOT NULL,
    "service_id" UUID NOT NULL,

    CONSTRAINT "appointment_services_pkey" PRIMARY KEY ("appointment_id","service_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "admins_email_key" ON "admins"("email");

-- CreateIndex
CREATE UNIQUE INDEX "customers_email_key" ON "customers"("email");

-- CreateIndex
CREATE INDEX "customers_phone_idx" ON "customers"("phone");

-- CreateIndex
CREATE INDEX "lubricators_active_idx" ON "lubricators"("active");

-- CreateIndex
CREATE INDEX "lubricator_shifts_weekday_idx" ON "lubricator_shifts"("weekday");

-- CreateIndex
CREATE UNIQUE INDEX "lubricator_shifts_lubricator_id_weekday_key" ON "lubricator_shifts"("lubricator_id", "weekday");

-- CreateIndex
CREATE UNIQUE INDEX "services_code_key" ON "services"("code");

-- CreateIndex
CREATE INDEX "appointments_starts_at_status_idx" ON "appointments"("starts_at", "status");

-- CreateIndex
CREATE INDEX "appointments_customer_id_status_idx" ON "appointments"("customer_id", "status");

-- CreateIndex
CREATE INDEX "appointments_lubricator_id_starts_at_idx" ON "appointments"("lubricator_id", "starts_at");

-- CreateIndex
CREATE INDEX "appointments_created_at_idx" ON "appointments"("created_at");

-- CreateIndex
CREATE INDEX "appointment_services_service_id_idx" ON "appointment_services"("service_id");

-- AddForeignKey
ALTER TABLE "lubricator_shifts" ADD CONSTRAINT "lubricator_shifts_lubricator_id_fkey" FOREIGN KEY ("lubricator_id") REFERENCES "lubricators"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_lubricator_id_fkey" FOREIGN KEY ("lubricator_id") REFERENCES "lubricators"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_created_by_admin_id_fkey" FOREIGN KEY ("created_by_admin_id") REFERENCES "admins"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointment_services" ADD CONSTRAINT "appointment_services_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointment_services" ADD CONSTRAINT "appointment_services_service_id_fkey" FOREIGN KEY ("service_id") REFERENCES "services"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ============================================================
-- Regras de integridade adicionais (não expressáveis no Prisma)
-- ============================================================

-- Impede dois agendamentos ativos para o mesmo lubrificador no mesmo horário.
CREATE UNIQUE INDEX "appointments_lubricator_slot_active_key"
  ON "appointments" ("lubricator_id", "starts_at")
  WHERE "status" = 'SCHEDULED' AND "lubricator_id" IS NOT NULL;

-- Impede bloqueios de horário inteiro duplicados.
CREATE UNIQUE INDEX "appointments_full_block_active_key"
  ON "appointments" ("starts_at")
  WHERE "status" = 'SCHEDULED' AND "lubricator_id" IS NULL;

-- Slots sempre em hora cheia.
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_starts_at_full_hour_chk"
  CHECK (date_trunc('hour', "starts_at") = "starts_at");

-- Agendamento online exige cliente e lubrificador.
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_online_requires_customer_chk"
  CHECK ("type" <> 'ONLINE' OR ("customer_id" IS NOT NULL AND "lubricator_id" IS NOT NULL));

ALTER TABLE "appointments" ADD CONSTRAINT "appointments_recorded_km_chk"
  CHECK ("recorded_km" IS NULL OR "recorded_km" >= 0);

-- Formatos HH:mm e coerência de turnos.
ALTER TABLE "lubricator_shifts" ADD CONSTRAINT "lubricator_shifts_weekday_chk" CHECK ("weekday" BETWEEN 0 AND 6);
ALTER TABLE "lubricator_shifts" ADD CONSTRAINT "lubricator_shifts_time_fmt_chk" CHECK (
  "start_time" ~ '^([01][0-9]|2[0-4]):[0-5][0-9]$' AND "end_time" ~ '^([01][0-9]|2[0-4]):[0-5][0-9]$'
  AND ("break_start" IS NULL OR "break_start" ~ '^([01][0-9]|2[0-4]):[0-5][0-9]$')
  AND ("break_end" IS NULL OR "break_end" ~ '^([01][0-9]|2[0-4]):[0-5][0-9]$'));
ALTER TABLE "lubricator_shifts" ADD CONSTRAINT "lubricator_shifts_order_chk" CHECK ("start_time" < "end_time");
ALTER TABLE "lubricator_shifts" ADD CONSTRAINT "lubricator_shifts_break_chk" CHECK (
  ("break_start" IS NULL AND "break_end" IS NULL)
  OR ("break_start" < "break_end" AND "break_start" >= "start_time" AND "break_end" <= "end_time"));

ALTER TABLE "store_hours" ADD CONSTRAINT "store_hours_weekday_chk" CHECK ("weekday" BETWEEN 0 AND 6);
ALTER TABLE "store_hours" ADD CONSTRAINT "store_hours_open_chk" CHECK (
  "is_open" = false OR ("open_time" IS NOT NULL AND "close_time" IS NOT NULL AND "open_time" < "close_time"));
ALTER TABLE "store_hour_exceptions" ADD CONSTRAINT "store_hour_exceptions_open_chk" CHECK (
  "is_open" = false OR ("open_time" IS NOT NULL AND "close_time" IS NOT NULL AND "open_time" < "close_time"));
