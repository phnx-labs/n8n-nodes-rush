import type {
	IDataObject,
	IExecuteFunctions,
	ILoadOptionsFunctions,
	INodeExecutionData,
	INodeListSearchResult,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError, sleep } from 'n8n-workflow';

import {
	rushApiRequest,
	type RushSession,
	sessionPath,
	simplifySession,
	STOPPED_STATUSES,
} from './GenericFunctions';
import { sessionFields, sessionOperations } from './SessionDescription';

const POLL_INTERVAL_MS = 10_000;

type SavedAgent = { id: string; name: string; harness?: string };

function matches(filter: string | undefined, ...values: Array<string | undefined>) {
	if (!filter) return true;
	const needle = filter.toLowerCase();
	return values.some((value) => value?.toLowerCase().includes(needle));
}

export class Rush implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Rush',
		name: 'rush',
		icon: { light: 'file:rush.svg', dark: 'file:rush.dark.svg' },
		group: ['transform'],
		version: [1],
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Run your agents on Rush: each session works in its own cloud computer and returns an answer, files or a pull request, with its cost',
		defaults: { name: 'Rush' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'rushApi', required: true }],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [{ name: 'Session', value: 'session' }],
				default: 'session',
			},
			...sessionOperations,
			...sessionFields,
		],
	};

	methods = {
		listSearch: {
			async searchAgents(
				this: ILoadOptionsFunctions,
				filter?: string,
			): Promise<INodeListSearchResult> {
				const available = await rushApiRequest.call(this, 'GET', '/agents/available');
				const harnesses = (available.harnesses ?? []) as Array<{
					name: string;
					display_name?: string;
				}>;
				const saved: SavedAgent[] = [];
				let cursor: string | undefined;
				for (let page = 0; page < 10; page++) {
					const body = await rushApiRequest.call(
						this,
						'GET',
						'/agents',
						undefined,
						cursor ? { cursor } : undefined,
					);
					saved.push(...((body.agents ?? []) as SavedAgent[]));
					cursor = body.next_cursor as string | undefined;
					if (!cursor) break;
				}
				const results = [
					...harnesses.map((harness) => ({
						name: harness.display_name ?? harness.name,
						value: harness.name,
					})),
					...saved.map((agent) => ({
						name: agent.harness
							? `${agent.name} (saved agent, ${agent.harness})`
							: `${agent.name} (saved agent)`,
						value: agent.id,
					})),
				].filter((option) => matches(filter, option.name, option.value));
				return { results };
			},

			async searchSessions(
				this: ILoadOptionsFunctions,
				filter?: string,
			): Promise<INodeListSearchResult> {
				const body = await rushApiRequest.call(this, 'GET', '/sessions', undefined, {
					limit: 100,
				});
				const sessions = (body.sessions ?? []) as RushSession[];
				const results = sessions
					.map((session) => ({
						name: `${session.recap?.headline ?? session.execution_id} (${session.status})`,
						value: session.execution_id,
					}))
					.filter((option) => matches(filter, option.name, option.value));
				return { results };
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const operation = this.getNodeParameter('operation', i) as string;
				const simplify = ['get', 'getAll', 'runAndWait', 'cancel'].includes(operation)
					? (this.getNodeParameter('simplify', i) as boolean)
					: false;
				const shape = (session: RushSession) => (simplify ? simplifySession(session) : session);

				if (operation === 'start' || operation === 'runAndWait') {
					const agent = this.getNodeParameter('agent', i, '', { extractValue: true }) as string;
					const input = this.getNodeParameter('input', i) as string;
					const extra = this.getNodeParameter('additionalFields', i, {}) as {
						model?: string;
						size?: string;
						requestId?: string;
					};
					const body: IDataObject = { agent: agent.trim(), input };
					if (extra.model?.trim()) body.model = extra.model.trim();
					if (extra.size) body.size = extra.size;
					if (extra.requestId?.trim()) body.request_id = extra.requestId.trim();

					let session = (await rushApiRequest.call(
						this,
						'POST',
						'/sessions',
						body,
						undefined,
						i,
					)) as RushSession;

					if (operation === 'runAndWait') {
						const maxWait = Math.max(this.getNodeParameter('maxWait', i, 600) as number, 15);
						const deadline = Date.now() + maxWait * 1000;
						const cancelSignal = this.getExecutionCancelSignal();
						while (
							!STOPPED_STATUSES.includes(session.status) &&
							Date.now() < deadline &&
							!cancelSignal?.aborted
						) {
							await sleep(Math.min(POLL_INTERVAL_MS, Math.max(deadline - Date.now(), 0)));
							try {
								session = (await rushApiRequest.call(
									this,
									'GET',
									sessionPath(session.execution_id),
									undefined,
									undefined,
									i,
								)) as RushSession;
							} catch (error) {
								const failure = new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
								failure.message = `Rush started session ${session.execution_id} but could not read it [Item ${i}]`;
								failure.description = `${failure.description ?? ''} The session keeps running: read it with 'Get' or stop it with 'Cancel' using ID ${session.execution_id}.`.trim();
								throw failure;
							}
						}
					}
					returnData.push({ json: shape(session), pairedItem: { item: i } });
				} else if (operation === 'get' || operation === 'cancel') {
					const sessionId = this.getNodeParameter('sessionId', i, '', {
						extractValue: true,
					}) as string;
					const session = (await rushApiRequest.call(
						this,
						operation === 'get' ? 'GET' : 'POST',
						sessionPath(sessionId, operation === 'get' ? '' : '/cancel'),
						undefined,
						undefined,
						i,
					)) as RushSession;
					returnData.push({ json: shape(session), pairedItem: { item: i } });
				} else if (operation === 'sendMessage') {
					const sessionId = this.getNodeParameter('sessionId', i, '', {
						extractValue: true,
					}) as string;
					const message = this.getNodeParameter('message', i) as string;
					const session = await rushApiRequest.call(
						this,
						'POST',
						sessionPath(sessionId, '/messages'),
						{ input: message },
						undefined,
						i,
					);
					returnData.push({ json: session, pairedItem: { item: i } });
				} else if (operation === 'getAll') {
					const limit = this.getNodeParameter('limit', i, 50) as number;
					const filters = this.getNodeParameter('filters', i, {}) as { status?: string };
					const qs: IDataObject = { limit };
					if (filters.status) qs.status = filters.status;
					const body = await rushApiRequest.call(this, 'GET', '/sessions', undefined, qs, i);
					for (const session of (body.sessions ?? []) as RushSession[]) {
						returnData.push({ json: shape(session), pairedItem: { item: i } });
					}
				} else {
					throw new NodeOperationError(
						this.getNode(),
						`The operation '${operation}' is not one this node offers`,
						{ itemIndex: i, description: "Choose an operation from the 'Operation' list" },
					);
				}
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: { error: (error as Error).message },
						pairedItem: { item: i },
					});
					continue;
				}
				if (error instanceof NodeOperationError) {
					throw new NodeOperationError(this.getNode(), error, { itemIndex: i });
				}
				throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
			}
		}

		return [returnData];
	}
}
