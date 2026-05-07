export type ReportCreatedEvent = {
	eventId: string;
	reportId: string;
	vehicleId: string;
	ownerId: string;
	issueTypeCode: number;
	createdAt: string;
};
