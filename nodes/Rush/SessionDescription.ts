import type { INodeProperties } from 'n8n-workflow';

const showFor = (operation: string[]) => ({ show: { resource: ['session'], operation } });

export const sessionOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['session'] } },
		options: [
			{
				name: 'Cancel',
				value: 'cancel',
				description: 'Stop a session and release its computer; a finished session keeps its answer',
				action: 'Cancel session',
			},
			{
				name: 'Get',
				value: 'get',
				description: 'Get a session with its status, answer, pull request and cost',
				action: 'Get session',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description: "Get many of your organization's sessions, newest first",
				action: 'Get many sessions',
			},
			{
				name: 'Run and Wait',
				value: 'runAndWait',
				description: 'Start a session and wait until it finishes, then return its answer',
				action: 'Run session and wait for result',
			},
			{
				name: 'Send Message',
				value: 'sendMessage',
				description: 'Send a follow-up message to a session; it continues on the same computer',
				action: 'Send message to session',
			},
			{
				name: 'Start',
				value: 'start',
				description: 'Start a session and return at once without waiting for its answer',
				action: 'Start session',
			},
		],
		default: 'runAndWait',
	},
];

export const sessionFields: INodeProperties[] = [
	{
		displayName: 'Agent',
		name: 'agent',
		type: 'resourceLocator',
		required: true,
		default: { mode: 'list', value: '' },
		description:
			'What does the work: Claude Code, Codex or OpenCode, or one of your saved agents, which brings its own model, instructions, skills and connections',
		displayOptions: showFor(['start', 'runAndWait']),
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				typeOptions: { searchListMethod: 'searchAgents', searchable: true },
			},
			{
				displayName: 'By Name or ID',
				name: 'id',
				type: 'string',
				placeholder: 'e.g. claude',
			},
		],
	},
	{
		displayName: 'Task',
		name: 'input',
		type: 'string',
		required: true,
		default: '',
		typeOptions: { rows: 4 },
		placeholder: 'e.g. Fix the flaky checkout test in acme/web and open a pull request',
		description:
			'What the agent should do, in plain words. For work on code, name the repository and what you expect back, such as a pull request.',
		displayOptions: showFor(['start', 'runAndWait']),
	},
	{
		displayName: 'Max Wait (Seconds)',
		name: 'maxWait',
		type: 'number',
		default: 600,
		typeOptions: { minValue: 15 },
		description:
			"How long to wait for the session to finish. If it is still running then, the node returns it as it stands; read it later with 'Get'.",
		displayOptions: showFor(['runAndWait']),
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: showFor(['start', 'runAndWait']),
		options: [
			{
				displayName: 'Computer Size',
				name: 'size',
				type: 'options',
				default: 'small',
				description: "The session's computer. Larger computers cost more per second.",
				options: [
					{ name: 'Small (2 vCPU, 4 GiB)', value: 'small' },
					{ name: 'Medium (4 vCPU, 8 GiB)', value: 'medium' },
					{ name: 'Large (8 vCPU, 8 GiB)', value: 'large' },
				],
			},
			{
				displayName: 'Model',
				name: 'model',
				type: 'string',
				default: '',
				placeholder: 'e.g. claude-opus-5-5',
				description:
					"A model the chosen agent's harness offers. Leave empty for the default, or for a saved agent, its own model.",
			},
			{
				displayName: 'Request ID',
				name: 'requestId',
				type: 'string',
				default: '',
				placeholder: 'e.g. 3f2b8c1e-6a4d-4e2f-9b7a-1c5d8e9f0a12',
				description:
					'A UUID that makes a retry safe: sending the same one again returns the session it first started instead of starting another',
			},
		],
	},
	{
		displayName: 'Session',
		name: 'sessionId',
		type: 'resourceLocator',
		required: true,
		default: { mode: 'list', value: '' },
		description: 'The session to use',
		displayOptions: showFor(['get', 'cancel', 'sendMessage']),
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				typeOptions: { searchListMethod: 'searchSessions', searchable: true },
			},
			{
				displayName: 'ID',
				name: 'id',
				type: 'string',
				placeholder: 'e.g. 7c1e9a4f-2b6d-4f83-a5c0-9e3d1b8f6a24',
			},
		],
	},
	{
		displayName: 'Message',
		name: 'message',
		type: 'string',
		required: true,
		default: '',
		typeOptions: { rows: 4 },
		placeholder: 'e.g. Also add a test for the empty cart',
		description: 'The follow-up instruction for the agent',
		displayOptions: showFor(['sendMessage']),
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		default: 50,
		typeOptions: { minValue: 1, maxValue: 100 },
		description: 'Max number of results to return',
		displayOptions: showFor(['getAll']),
	},
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: showFor(['getAll']),
		options: [
			{
				displayName: 'Status',
				name: 'status',
				type: 'options',
				default: 'completed',
				options: [
					{ name: 'Cancelled', value: 'cancelled' },
					{ name: 'Completed', value: 'completed' },
					{ name: 'Expired', value: 'expired' },
					{ name: 'Failed', value: 'failed' },
					{ name: 'Needs Review', value: 'needs_review' },
					{ name: 'Queued', value: 'queued' },
					{ name: 'Running', value: 'running' },
				],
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
		displayOptions: showFor(['get', 'getAll', 'runAndWait', 'cancel']),
	},
];
