export const VEHICLE_TYPE = {
	CAR: 1,
	MOTORCYCLE: 2,
	SCOOTER: 3,
} as const;

export const VEHICLE_TYPE_LABEL: Record<number, string> = {
	[VEHICLE_TYPE.CAR]: 'Car',
	[VEHICLE_TYPE.MOTORCYCLE]: 'Motorcycle',
	[VEHICLE_TYPE.SCOOTER]: 'Scooter',
};

export const ISSUE_TYPE = {
	BLOCKING_EXIT: 1,
	WRONG_PARKING: 2,
	DAMAGED: 3,
	OTHER: 4,
} as const;

export const ISSUE_TYPE_LABEL: Record<number, string> = {
	[ISSUE_TYPE.BLOCKING_EXIT]: 'Blocking exit',
	[ISSUE_TYPE.WRONG_PARKING]: 'Wrong parking',
	[ISSUE_TYPE.DAMAGED]: 'Damaged vehicle',
	[ISSUE_TYPE.OTHER]: 'Other',
};

export const REPORT_STATUS = {
	PENDING: 1,
	PROCESSING: 2,
	SENT: 3,
	FAILED: 4,
	NEEDS_REVIEW: 5,
} as const;

export const REPORT_STATUS_LABEL: Record<number, string> = {
	[REPORT_STATUS.PENDING]: 'Pending',
	[REPORT_STATUS.PROCESSING]: 'Processing',
	[REPORT_STATUS.SENT]: 'Sent',
	[REPORT_STATUS.FAILED]: 'Failed',
	[REPORT_STATUS.NEEDS_REVIEW]: 'Needs review',
};

export const OUTBOX_STATUS = {
	PENDING: 1,
	PUBLISHED: 2,
	FAILED: 3,
} as const;

export const OUTBOX_STATUS_LABEL: Record<number, string> = {
	[OUTBOX_STATUS.PENDING]: 'Pending',
	[OUTBOX_STATUS.PUBLISHED]: 'Published',
	[OUTBOX_STATUS.FAILED]: 'Failed',
};

export const EVENT_TYPE = {
	REPORT_CREATED: 1,
} as const;

export const EVENT_TYPE_LABEL: Record<number, string> = {
	[EVENT_TYPE.REPORT_CREATED]: 'Report created',
};

export const ALLOWED_ISSUE_TYPE_CODES: number[] = Object.values(ISSUE_TYPE);

export const NOTIFICATION_CHANNEL = {
	TELEGRAM: 1,
} as const;

export const NOTIFICATION_CHANNEL_LABEL: Record<number, string> = {
	[NOTIFICATION_CHANNEL.TELEGRAM]: 'Telegram',
};

export const NOTIFICATION_STATUS = {
	PENDING: 1,
	SENDING: 2,
	SENT: 3,
	FAILED: 4,
	UNKNOWN: 5,
} as const;

export const NOTIFICATION_STATUS_LABEL: Record<number, string> = {
	[NOTIFICATION_STATUS.PENDING]: 'Pending',
	[NOTIFICATION_STATUS.SENDING]: 'Sending',
	[NOTIFICATION_STATUS.SENT]: 'Sent',
	[NOTIFICATION_STATUS.FAILED]: 'Failed',
	[NOTIFICATION_STATUS.UNKNOWN]: 'Unknown',
};

export const PUBLIC_REPORT_REQUEST_STATUS = {
	PROCESSING: 1,
	COMPLETED: 2,
	FAILED: 3,
} as const;

export const NOTIFICATION_LOG_STATUS = {
	CREATED: 1,
	SENDING: 2,
	SENT: 3,
	FAILED: 4,
	RETRY_SCHEDULED: 5,
	DEAD_LETTERED: 6,
	MARKED_UNKNOWN: 7,
	MANUAL_RETRY_CREATED: 8,
	MANUAL_MARKED_SENT: 9,
	MANUAL_MARKED_FAILED: 10,
} as const;
