import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class RushApi implements ICredentialType {
	name = 'rushApi';

	displayName = 'Rush API';

	icon: Icon = { light: 'file:../nodes/Rush/rush.svg', dark: 'file:../nodes/Rush/rush.dark.svg' };

	documentationUrl = 'https://github.com/phnx-labs/n8n-nodes-rush#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			description:
				'An API key from the Developers page at cloud.getrush.ai. It starts with rk_live_ and is shown once.',
		},
		{
			displayName: 'Organization',
			name: 'organization',
			type: 'string',
			required: true,
			default: '',
			placeholder: 'e.g. acme',
			description:
				'Your organization, the part after /o/ in the example requests on the Developers page',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://api.phoenix.so',
			url: '=/o/{{encodeURIComponent($credentials.organization.trim())}}/agents',
			method: 'GET',
		},
	};
}
