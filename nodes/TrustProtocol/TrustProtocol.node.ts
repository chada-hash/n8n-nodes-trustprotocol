import {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	NodeConnectionTypes,
	NodeOperationError,
} from 'n8n-workflow';

export class TrustProtocol implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'TrustProtocol',
		name: 'trustProtocol',
		icon: 'file:trustprotocol.svg',
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"]}}',
		description:
			'Gouvernance et traçabilité cryptographique pour les actions de vos agents IA (EU AI Act Article 12)',
		defaults: {
			name: 'TrustProtocol',
		},
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'trustProtocolApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Opération',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Intercepter une action',
						value: 'intercept',
						description:
							"Soumet l'action d'un agent IA à TrustProtocol avant exécution. Retourne autorisé/bloqué, un score de risque et une attestation signée.",
						action: 'Intercepter une action',
					},
					{
						name: "Lister les approbations en attente",
						value: 'getApprovals',
						description: "Récupère les actions actuellement en attente de validation humaine",
						action: 'Lister les approbations en attente',
					},
					{
						name: 'Résoudre une approbation',
						value: 'resolveApproval',
						description: 'Approuve ou rejette une action en attente de validation',
						action: 'Résoudre une approbation',
					},
					{
						name: "Consulter le journal d'audit",
						value: 'getLedger',
						description: "Récupère l'historique des actions journalisées",
						action: "Consulter le journal d'audit",
					},
					{
						name: "Vérifier l'intégrité de la chaîne",
						value: 'verifyChain',
						description: "Vérifie que la chaîne d'attestations n'a pas été altérée",
						action: "Vérifier l'intégrité de la chaîne",
					},
					{
						name: 'Consulter le budget',
						value: 'getBudget',
						description: "Récupère l'état du budget d'un agent (dépensé / restant)",
						action: 'Consulter le budget',
					},
				],
				default: 'intercept',
			},

			// ───────────────────── INTERCEPT ─────────────────────
			{
				displayName: 'Agent ID',
				name: 'agentId',
				type: 'string',
				default: '',
				required: true,
				displayOptions: { show: { operation: ['intercept', 'getBudget'] } },
				description: "Identifiant de l'agent IA (ex: agent-finance-01)",
			},
			{
				displayName: 'Description de l\'action',
				name: 'action',
				type: 'string',
				default: '',
				required: true,
				displayOptions: { show: { operation: ['intercept'] } },
				description: 'Texte libre décrivant ce que l\'agent veut faire (ex: "Virer 2400€ au fournisseur ACME")',
			},
			{
				displayName: 'Coût (EUR)',
				name: 'costEur',
				type: 'number',
				default: 0,
				required: true,
				displayOptions: { show: { operation: ['intercept'] } },
				description: "Montant ou coût estimé de l'action en euros",
			},
			{
				displayName: 'User ID',
				name: 'userId',
				type: 'string',
				default: '',
				required: true,
				displayOptions: { show: { operation: ['intercept', 'resolveApproval'] } },
				description:
					"Identifiant de la personne humaine responsable de l'action. Doit correspondre à un utilisateur enregistré via l'API /users (requis pour la traçabilité Article 12).",
			},
			{
				displayName: 'Options supplémentaires',
				name: 'additionalFields',
				type: 'collection',
				placeholder: 'Ajouter un champ',
				default: {},
				displayOptions: { show: { operation: ['intercept'] } },
				options: [
					{
						displayName: 'Modèle IA',
						name: 'modelId',
						type: 'string',
						default: '',
						description: 'Ex: gpt-4o, claude-sonnet-4-6, mistral-large',
					},
					{
						displayName: 'Limite de budget (EUR)',
						name: 'budgetLimit',
						type: 'number',
						default: 0.15,
						description: "Limite de dépense pour cet agent si elle n'est pas déjà définie",
					},
					{
						displayName: 'Session ID',
						name: 'sessionId',
						type: 'string',
						default: '',
						description: 'Identifiant de session ou de workflow',
					},
				],
			},

			// ───────────────────── RESOLVE APPROVAL ─────────────────────
			{
				displayName: 'Approval ID',
				name: 'approvalId',
				type: 'string',
				default: '',
				required: true,
				displayOptions: { show: { operation: ['resolveApproval'] } },
				description: "Identifiant de la demande d'approbation (renvoyé par 'Lister les approbations')",
			},
			{
				displayName: 'Décision',
				name: 'approved',
				type: 'options',
				options: [
					{ name: 'Approuver', value: true },
					{ name: 'Rejeter', value: false },
				],
				default: true,
				required: true,
				displayOptions: { show: { operation: ['resolveApproval'] } },
			},

			// ───────────────────── LEDGER ─────────────────────
			{
				displayName: 'Filtrer par Agent ID',
				name: 'ledgerAgentId',
				type: 'string',
				default: '',
				displayOptions: { show: { operation: ['getLedger'] } },
				description: 'Optionnel — laissez vide pour voir toutes les actions',
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];
		const operation = this.getNodeParameter('operation', 0) as string;

		for (let i = 0; i < items.length; i++) {
			try {
				let responseData;

				if (operation === 'intercept') {
					const agentId = this.getNodeParameter('agentId', i) as string;
					const action = this.getNodeParameter('action', i) as string;
					const costEur = this.getNodeParameter('costEur', i) as number;
					const userId = this.getNodeParameter('userId', i) as string;
					const additionalFields = this.getNodeParameter('additionalFields', i, {}) as {
						modelId?: string;
						budgetLimit?: number;
						sessionId?: string;
					};

					const body: IDataObject = {
						agent_id: agentId,
						action,
						cost_eur: costEur,
						user_id: userId,
					};
					if (additionalFields.modelId) body.model_id = additionalFields.modelId;
					if (additionalFields.budgetLimit) body.budget_limit = additionalFields.budgetLimit;
					if (additionalFields.sessionId) body.session_id = additionalFields.sessionId;

					responseData = await this.helpers.httpRequestWithAuthentication.call(
						this,
						'trustProtocolApi',
						{
							method: 'POST',
							url: '={{$credentials.baseUrl}}/intercept',
							body,
							json: true,
						},
					);
				}

				else if (operation === 'getApprovals') {
					responseData = await this.helpers.httpRequestWithAuthentication.call(
						this,
						'trustProtocolApi',
						{
							method: 'GET',
							url: '={{$credentials.baseUrl}}/approvals',
							json: true,
						},
					);
				}

				else if (operation === 'resolveApproval') {
					const approvalId = this.getNodeParameter('approvalId', i) as string;
					const approved = this.getNodeParameter('approved', i) as boolean;
					const userId = this.getNodeParameter('userId', i) as string;

					responseData = await this.helpers.httpRequestWithAuthentication.call(
						this,
						'trustProtocolApi',
						{
							method: 'PUT',
							url: `={{$credentials.baseUrl}}/approvals/${approvalId}`,
							body: { approved, user_id: userId },
							json: true,
						},
					);
				}

				else if (operation === 'getLedger') {
					const ledgerAgentId = this.getNodeParameter('ledgerAgentId', i, '') as string;
					const qs: Record<string, string> = {};
					if (ledgerAgentId) qs.agent_id = ledgerAgentId;

					responseData = await this.helpers.httpRequestWithAuthentication.call(
						this,
						'trustProtocolApi',
						{
							method: 'GET',
							url: '={{$credentials.baseUrl}}/ledger',
							qs,
							json: true,
						},
					);
				}

				else if (operation === 'verifyChain') {
					responseData = await this.helpers.httpRequestWithAuthentication.call(
						this,
						'trustProtocolApi',
						{
							method: 'GET',
							url: '={{$credentials.baseUrl}}/verify-chain',
							json: true,
						},
					);
				}

				else if (operation === 'getBudget') {
					const agentId = this.getNodeParameter('agentId', i) as string;

					responseData = await this.helpers.httpRequestWithAuthentication.call(
						this,
						'trustProtocolApi',
						{
							method: 'GET',
							url: `={{$credentials.baseUrl}}/budget/${agentId}`,
							json: true,
						},
					);
				}

				else {
					throw new NodeOperationError(this.getNode(), `Opération inconnue: ${operation}`, {
						itemIndex: i,
					});
				}

				returnData.push({
					json: responseData as IDataObject,
					pairedItem: { item: i },
				});
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: i },
					});
					continue;
				}
				throw error;
			}
		}

		return [returnData];
	}
}
