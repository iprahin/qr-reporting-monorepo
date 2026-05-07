/*
  Warnings:

  - A unique constraint covering the columns `[report_id]` on the table `outbox_events` will be added. If there are existing duplicate values, this will fail.

*/
-- DropIndex
DROP INDEX "outbox_events_report_id_type_code_key";

-- CreateIndex
CREATE UNIQUE INDEX "outbox_events_report_id_key" ON "outbox_events"("report_id");
