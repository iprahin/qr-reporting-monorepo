-- CreateTable
CREATE TABLE "notification_logs" (
    "id" UUID NOT NULL,
    "delivery_id" UUID,
    "event_id" UUID NOT NULL,
    "report_id" UUID NOT NULL,
    "channel_code" SMALLINT NOT NULL,
    "status_code" SMALLINT NOT NULL,
    "message" VARCHAR(1000),
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notification_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notification_logs_delivery_id_idx" ON "notification_logs"("delivery_id");

-- CreateIndex
CREATE INDEX "notification_logs_event_id_idx" ON "notification_logs"("event_id");

-- CreateIndex
CREATE INDEX "notification_logs_report_id_idx" ON "notification_logs"("report_id");

-- CreateIndex
CREATE INDEX "notification_logs_created_at_idx" ON "notification_logs"("created_at");
