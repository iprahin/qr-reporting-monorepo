import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { resourceFromAttributes } from '@opentelemetry/resources';
import { ATTR_SERVICE_NAME } from '@opentelemetry/semantic-conventions';
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';

let sdk: NodeSDK | null = null;

export function startTelemetry(serviceName: string): void {
	if (process.env.OTEL_ENABLED !== 'true') {
		return;
	}

	if (sdk) {
		return;
	}

	const otlpEndpoint =
		process.env.OTEL_EXPORTER_OTLP_ENDPOINT ?? 'http://localhost:4318';

	const traceExporter = new OTLPTraceExporter({
		url: `${otlpEndpoint}/v1/traces`,
	});

	const metricExporter = new OTLPMetricExporter({
		url: `${otlpEndpoint}/v1/metrics`,
	});

	sdk = new NodeSDK({
		resource: resourceFromAttributes({
			[ATTR_SERVICE_NAME]: serviceName,
		}),
		traceExporter,
		metricReader: new PeriodicExportingMetricReader({
			exporter: metricExporter,
			exportIntervalMillis: 10000,
		}),
		instrumentations: [
			getNodeAutoInstrumentations({
				'@opentelemetry/instrumentation-fs': {
					enabled: false,
				},
			}),
		],
	});

	sdk.start();
}

export async function shutdownTelemetry(): Promise<void> {
	if (!sdk) {
		return;
	}

	await sdk.shutdown();
	sdk = null;
}
