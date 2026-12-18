import communityNodes from '@n8n/eslint-plugin-community-nodes';
import { config } from '@n8n/node-cli/eslint';
import { globalIgnores } from 'eslint/config';

// @n8n/node-cli bundles an older community-nodes plugin. The n8n verification scanner
// (npx @n8n/scan-community-package) runs the current one, so its recommended rules run here too,
// under their own prefix since the old plugin already owns @n8n/community-nodes.
const SCANNER_PREFIX = 'n8n-scanner';
const recommended = [communityNodes.configs.recommended].flat();
const scannerRules = Object.fromEntries(
	recommended.flatMap((entry) =>
		Object.entries(entry.rules ?? {}).map(([name, level]) => [
			name.replace(/^@n8n\/community-nodes\//, `${SCANNER_PREFIX}/`),
			level,
		]),
	),
);

export default [
	...config,
	{
		files: ['nodes/**/*.ts', 'credentials/**/*.ts'],
		plugins: { [SCANNER_PREFIX]: communityNodes },
		rules: scannerRules,
	},
	globalIgnores(['.claude/**', '.conductor/**', 'dist/**']),
];
