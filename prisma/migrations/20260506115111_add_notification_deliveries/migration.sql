-- CreateTable
CREATE TABLE "notification_deliveries" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "report_id" UUID NOT NULL,
    "channel_code" SMALLINT NOT NULL,
    "recipient" TEXT NOT NULL,
    "status_code" SMALLINT NOT NULL DEFAULT 1,
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "external_message_id" TEXT,
    "last_error" VARCHAR(1000),
    "sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notification_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notification_deliveries_report_id_idx" ON "notification_deliveries"("report_id");

-- CreateIndex
CREATE INDEX "notification_deliveries_status_code_created_at_idx" ON "notification_deliveries"("status_code", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "notification_deliveries_event_id_channel_code_key" ON "notification_deliveries"("event_id", "channel_code");

-- AddForeignKey
ALTER TABLE "notification_deliveries" ADD CONSTRAINT "notification_deliveries_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
