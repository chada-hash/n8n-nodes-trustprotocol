import {
	IAuthenticateGeneric,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class TrustProtocolApi implements ICredentialType {
	name = 'trustProtocolApi';

	displayName = 'TrustProtocol API';

	documentationUrl = 'https://trustprotocol.tech/docs';

	properties: INodeProperties[] = [
		{
			displayName: 'Clé API',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description: 'Votre clé API TrustProtocol (reçue par email, format tp-...).',
		},
		{
			displayName: 'URL de base',
			name: 'baseUrl',
			type: 'string',
			default: 'https://api.trustprotocol.tech',
			required: true,
			description: "URL de l'API TrustProtocol. Ne changez pas sauf instance dédiée.",
		},
	];

	// Injecte automatiquement l'en-tête x-api-key sur chaque requête
	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				'x-api-key': '={{$credentials.apiKey}}',
			},
		},
	};

	// FIX: /health has no auth dependency at all in the API — testing
	// against it would make any string "pass" as a valid key. /ledger
	// requires a real, valid client API key, so it's a genuine auth check.
	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl}}',
			url: '/ledger',
			method: 'GET',
		},
	};
}
