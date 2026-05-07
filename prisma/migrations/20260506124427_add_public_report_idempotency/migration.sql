/*
  Warnings:

  - A unique constraint covering the columns `[report_id,type_code]` on the table `outbox_events` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "outbox_events" ADD COLUMN     "report_id" UUID;

-- CreateTable
CREATE TABLE "public_report_requests" (
    "id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "key_hash" CHAR(64) NOT NULL,
    "payload_hash" CHAR(64) NOT NULL,
    "report_id" UUID,
    "response_body" JSONB,
    "status_code" SMALLINT NOT NULL DEFAULT 1,
    "error_text" VARCHAR(1000),
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "public_report_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "public_report_requests_expires_at_idx" ON "public_report_requests"("expires_at");

-- CreateIndex
CREATE INDEX "public_report_requests_report_id_idx" ON "public_report_requests"("report_id");

-- CreateIndex
CREATE UNIQUE INDEX "public_report_requests_vehicle_id_key_hash_key" ON "public_report_requests"("vehicle_id", "key_hash");

-- CreateIndex
CREATE INDEX "outbox_events_report_id_idx" ON "outbox_events"("report_id");

-- CreateIndex
CREATE UNIQUE INDEX "outbox_events_report_id_type_code_key" ON "outbox_events"("report_id", "type_code");

-- AddForeignKey
ALTER TABLE "public_report_requests" ADD CONSTRAINT "public_report_requests_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "reports"("id") ON DELETE SET NULL ON UPDATE CASCADE;
