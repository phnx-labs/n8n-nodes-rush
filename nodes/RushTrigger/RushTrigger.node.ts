import type {
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	IPollFunctions,
} from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';

import { rushApiRequest, type RushSession, simplifySession } from '../Rush/GenericFunctions';

const finishedAt = (session: RushSession) => session.completed_at ?? session.created_at ?? '';

export class RushTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Rush Trigger',
		name: 'rushTrigger',
		icon: { light: 'file:../Rush/rush.svg', dark: 'file:../Rush/rush.dark.svg' },
		group: ['trigger'],
		version: [1],
		subtitle: '={{"Session " + $parameter["statuses"].join(", ")}}',
		description: 'Starts the workflow when a session in your Rush organization finishes',
		defaults: { name: 'Rush Trigger' },
		polling: true,
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'rushApi', required: true }],
		properties: [
			{
				displayName: 'Statuses',
				name: 'statuses',
				type: 'multiOptions',
				required: true,
				default: ['completed'],
				description: 'Which endings start the workflow',
				options: [
					{
						name: 'Completed',
						value: 'completed',
						description: 'The session finished with the proof it was asked for',
					},
					{
						name: 'Failed',
						value: 'failed',
						description: 'The session ended without finishing its work',
					},
					{
						name: 'Needs Review',
						value: 'needs_review',
						description: 'The session finished without the proof it was asked for',
					},
				],
			},
			{
				displayName: 'Simplify',
				name: 'simplify',
				type: 'boolean',
				default: true,
				description:
					'Whether to return a simplified version of the response instead of the raw data',
			},
		],
	};

	async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
		const statuses = this.getNodeParameter('statuses', []) as string[];
		const simplify = this.getNodeParameter('simplify', true) as boolean;
		const state = this.getWorkflowStaticData('node') as { lastFinishedAt?: string };

		const sessions: RushSession[] = [];
		for (const status of statuses) {
			const body = await rushApiRequest.call(this, 'GET', '/sessions', undefined, {
				status,
				limit: 100,
			});
			sessions.push(...((body.sessions ?? []) as RushSession[]));
		}
		sessions.sort((a, b) => finishedAt(a).localeCompare(finishedAt(b)));
		const toItem = (session: RushSession): INodeExecutionData => ({
			json: simplify ? simplifySession(session) : session,
		});

		if (this.getMode() === 'manual') {
			const newest = sessions[sessions.length - 1];
			return newest ? [[toItem(newest)]] : null;
		}

		if (!state.lastFinishedAt) {
			state.lastFinishedAt = sessions.length
				? finishedAt(sessions[sessions.length - 1])
				: new Date().toISOString();
			return null;
		}

		const fresh = sessions.filter((session) => finishedAt(session) > state.lastFinishedAt!);
		if (!fresh.length) return null;
		state.lastFinishedAt = finishedAt(fresh[fresh.length - 1]);
		return [fresh.map(toItem)];
	}
}
