import {
	context,
	propagation,
	TextMapGetter,
	TextMapSetter,
} from '@opentelemetry/api';

export type TraceCarrier = Record<string, string>;

const setter: TextMapSetter<TraceCarrier> = {
	set(carrier, key, value) {
		carrier[key] = value;
	},
};

const getter: TextMapGetter<Record<string, unknown>> = {
	keys(carrier) {
		return Object.keys(carrier);
	},
	get(carrier, key) {
		const value = carrier[key];

		if (typeof value === 'string') {
			return value;
		}

		if (Array.isArray(value)) {
			return value
				.map(toTraceHeaderValue)
				.filter((item): item is string => item !== undefined);
		}

		return toTraceHeaderValue(value);
	},
};

function toTraceHeaderValue(value: unknown): string | undefined {
	if (typeof value === 'string') {
		return value;
	}

	if (typeof value === 'number' || typeof value === 'boolean') {
		return String(value);
	}

	return undefined;
}
export function injectCurrentTraceContext(): TraceCarrier {
	const carrier: TraceCarrier = {};

	propagation.inject(context.active(), carrier, setter);

	return carrier;
}

export function extractTraceContext(carrier: Record<string, unknown>) {
	return propagation.extract(context.active(), carrier, getter);
}
