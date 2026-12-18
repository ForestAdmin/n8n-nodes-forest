import type {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class ForestGatewayApi implements ICredentialType {
	name = 'forestGatewayApi';

	displayName = 'Forest Gateway API';

	icon = 'file:forest.svg' as const;

	documentationUrl = 'https://docs.forest.app/product/embed/gateway#authentication';

	properties: INodeProperties[] = [
		{
			displayName: 'Gateway API URL',
			name: 'baseUrl',
			type: 'string',
			default: '',
			required: true,
			placeholder: 'e.g. https://my-agent.example.com/api',
			description:
				'The URL of your Forest Gateway API: your agent URL, its Gateway base path if any, then /api',
		},
		{
			displayName: 'Application Token',
			name: 'applicationToken',
			type: 'string',
			typeOptions: {
				password: true,
			},
			default: '',
			required: true,
			description:
				'The application token of a Forest service account. Its role and teams decide what the node can read and run.',
		},
		{
			displayName: 'Timezone',
			name: 'timezone',
			type: 'string',
			default: 'UTC',
			placeholder: 'e.g. Europe/Paris',
			description: 'The IANA timezone sent with every request, used to evaluate date filters',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				'X-Forest-Gateway-Key': '={{$credentials.applicationToken}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl.replace(/\\/+$/, "")}}',
			url: '/agent/v1/context',
			method: 'GET',
		},
	};
}
