export const RABBIT_EXCHANGE = 'rental.events';
export const RABBIT_RETRY_EXCHANGE = 'rental.retry';
export const RABBIT_DLX_EXCHANGE = 'rental.dlx';

export const RABBIT_QUEUE = 'report.notifications';
export const RABBIT_RETRY_QUEUE = 'report.notifications.retry';
export const RABBIT_DEAD_QUEUE = 'report.notifications.dead';

export const RABBIT_ROUTING_KEY = 'report.created';
export const RABBIT_RETRY_ROUTING_KEY = 'report.retry';
export const RABBIT_DEAD_ROUTING_KEY = 'report.dead';

export const RETRY_DELAY_MS = 10000;
export const MAX_RETRY_ATTEMPTS = 3;
