import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	ILoadOptionsFunctions,
	INode,
	IPollFunctions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

export const RUSH_API_URL = 'https://api.phoenix.so';

// A session in any of these states does not move on by itself.
export const STOPPED_STATUSES = [
	'completed',
	'needs_review',
	'failed',
	'cancelled',
	'expired',
	'paused',
	'input_required',
];

export type RushSession = IDataObject & {
	execution_id: string;
	status: string;
	created_at?: string;
	completed_at?: string;
	error?: { code?: string; message?: string };
	recap?: { headline?: string; points?: string[] };
};

type RushContext = IExecuteFunctions | ILoadOptionsFunctions | IPollFunctions;

// n8n hands back an error it already wrapped, so the Rush body can sit one or two causes deep.
function failureDetails(error: unknown) {
	let status: number | undefined;
	let body: IDataObject = {};
	let current = error as IDataObject | undefined;
	for (let depth = 0; current && depth < 4; depth++) {
		const response = (current.response ?? {}) as IDataObject;
		status ??= Number(current.httpCode ?? response.status ?? response.statusCode) || undefined;
		const candidate = (response.data ?? response.body ?? current.errorResponse) as IDataObject;
		if (candidate && typeof candidate === 'object' && !Object.keys(body).length) body = candidate;
		current = current.cause as IDataObject | undefined;
	}
	const code = typeof body.code === 'string' ? body.code : undefined;
	const sentence = typeof body.error === 'string' ? body.error : undefined;
	return { status, code, sentence };
}

export function rushFailure(node: INode, error: unknown, itemIndex?: number): NodeApiError {
	const { status, code, sentence } = failureDetails(error);
	let message = sentence ?? 'Rush did not accept the request';
	let description = code ? `Rush answered ${status ? `${status} ` : ''}${code}` : undefined;
	if (status === 401) {
		message = 'Rush did not accept the API key';
		description =
			"Check 'API Key' and 'Organization' in the Rush credential. A revoked or expired key needs a new one from the Developers page at cloud.getrush.ai.";
	} else if (status === 404) {
		message = sentence ?? 'Rush found nothing at this address';
		description =
			"Check the 'Session' or 'Agent' value and the credential's 'Organization'. An API key reads only its own organization.";
	} else if (status === 429) {
		description = 'Rush limits each account to 1,800 requests a minute. Wait a minute and run it again.';
	}
	if (itemIndex !== undefined) message = `${message} [Item ${itemIndex}]`;
	const wrapped = new NodeApiError(node, error as JsonObject, { itemIndex });
	wrapped.message = message;
	if (description) wrapped.description = description;
	if (status) wrapped.httpCode = String(status);
	return wrapped;
}

export async function rushApiRequest(
	this: RushContext,
	method: IHttpRequestMethods,
	path: string,
	body?: IDataObject,
	qs?: IDataObject,
	itemIndex?: number,
): Promise<IDataObject> {
	const credentials = await this.getCredentials('rushApi');
	const org = encodeURIComponent(String(credentials.organization).trim());
	try {
		return (await this.helpers.httpRequestWithAuthentication.call(this, 'rushApi', {
			method,
			url: `${RUSH_API_URL}/o/${org}${path}`,
			body,
			qs,
			json: true,
		})) as IDataObject;
	} catch (error) {
		throw rushFailure(this.getNode(), error, itemIndex);
	}
}

export function sessionPath(sessionId: string, suffix = ''): string {
	return `/sessions/${encodeURIComponent(sessionId.trim())}${suffix}`;
}

export function simplifySession(session: RushSession): IDataObject {
	const simple: IDataObject = {
		execution_id: session.execution_id,
		status: session.status,
		result: session.result,
		recap_headline: session.recap?.headline,
		pr_url: session.pr_url,
		total_cost_usd: session.total_cost_usd,
		error_code: session.error?.code,
		error_message: session.error?.message,
		created_at: session.created_at,
		completed_at: session.completed_at,
	};
	for (const key of Object.keys(simple)) {
		if (simple[key] === undefined) delete simple[key];
	}
	return simple;
}
