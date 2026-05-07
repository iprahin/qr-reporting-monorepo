const path = require('node:path');
const nodeExternals = require('webpack-node-externals');

const appWorkspacePackages = [
	/^@app\/contracts($|\/)/,
	/^@app\/database($|\/)/,
];

module.exports = (config) => {
	config.resolve = config.resolve || {};

	config.resolve.extensions = Array.from(
		new Set([
			'.ts',
			'.tsx',
			'.js',
			'.json',
			...(config.resolve.extensions || []),
		]),
	);

	config.resolve.alias = {
		...(config.resolve.alias || {}),

		'@app/contracts': path.resolve(__dirname, 'libs/contracts/src'),
		'@app/database': path.resolve(__dirname, 'libs/database/src'),
		'@observability': path.resolve(__dirname, 'libs/observability/src'),
		'@notification-logs': path.resolve(__dirname, 'libs/notification-logs/src'),
	};

	/**
	 * Важно:
	 * Nest/webpack для backend обычно оставляет node_modules внешними.
	 * Это нормально для обычных npm-пакетов.
	 *
	 * Но @app/contracts и @app/database — это наши workspace-библиотеки.
	 * Их нужно НЕ оставлять внешними, а компилировать вместе с приложением.
	 */
	config.externals = [
		nodeExternals({
			allowlist: appWorkspacePackages,
		}),
	];

	return config;
};
