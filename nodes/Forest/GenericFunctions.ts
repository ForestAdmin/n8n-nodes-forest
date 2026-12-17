import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

const CREDENTIAL_TYPE = 'forestGatewayApi';
const API_PREFIX = '/agent/v1';
export const PAGE_SIZE = 100;

type Context = IExecuteFunctions | ILoadOptionsFunctions;

export type ContextField = {
	field: string;
	type: unknown;
	relationship?: 'BelongsTo' | 'HasOne' | 'HasMany' | 'BelongsToMany' | string;
	reference?: string;
};

export type ContextAction = {
	id: string;
	name: string;
	type: 'single' | 'bulk' | 'global';
};

export type ContextCollection = {
	name: string;
	fields: ContextField[];
	actions: ContextAction[];
};

/** Builds a path segment from a schema name: names may contain characters that are not URL-safe. */
export function segment(name: string): string {
	return encodeURIComponent(name);
}

/** The Gateway API answers errors as `{ error: { type, status, message } }`. */
function readGatewayError(error: unknown): { type?: string; message?: string } | undefined {
	const response = (error as { response?: { data?: unknown; body?: unknown } }).response;
	const payload = (response?.data ?? response?.body) as { error?: unknown } | undefined;
	const gatewayError = payload?.error;

	if (gatewayError && typeof gatewayError === 'object') {
		return gatewayError as { type?: string; message?: string };
	}

	return undefined;
}

export async function forestApiRequest(
	this: Context,
	method: IHttpRequestMethods,
	endpoint: string,
	body?: IDataObject,
): Promise<IDataObject> {
	const credentials = await this.getCredentials(CREDENTIAL_TYPE);
	const baseUrl = String(credentials.baseUrl ?? '')
		.trim()
		.replace(/\/+$/, '');
	const timezone = String(credentials.timezone ?? '').trim() || 'UTC';

	const options: IHttpRequestOptions = {
		method,
		url: `${baseUrl}${API_PREFIX}${endpoint}`,
		headers: { 'X-Forest-Timezone': timezone },
		json: true,
	};

	if (body !== undefined) {
		options.body = body;
	}

	try {
		return (await this.helpers.httpRequestWithAuthentication.call(
			this,
			CREDENTIAL_TYPE,
			options,
		)) as IDataObject;
	} catch (error) {
		const gatewayError = readGatewayError(error);

		throw new NodeApiError(this.getNode(), error as JsonObject, {
			message: gatewayError?.message,
			description: gatewayError?.type ? `Forest Gateway error: ${gatewayError.type}` : undefined,
		});
	}
}

/** Walks the pages of a list route until a short page says the collection is exhausted. */
export async function forestApiRequestAllItems(
	this: IExecuteFunctions,
	endpoint: string,
	body: IDataObject,
	limit?: number,
): Promise<IDataObject[]> {
	const records: IDataObject[] = [];
	let offset = 0;
	let pageLength: number;

	do {
		const response = await forestApiRequest.call(this, 'POST', endpoint, {
			...body,
			page: { limit: PAGE_SIZE, offset },
		});
		const page = (response.data as IDataObject[]) ?? [];
		records.push(...page);
		pageLength = page.length;
		offset += PAGE_SIZE;
	} while (pageLength === PAGE_SIZE && (limit === undefined || records.length < limit));

	return limit === undefined ? records : records.slice(0, limit);
}

export async function getContextCollections(this: Context): Promise<ContextCollection[]> {
	const response = await forestApiRequest.call(this, 'GET', '/context');

	return (response.collections as ContextCollection[]) ?? [];
}

export async function getContextCollection(
	this: Context,
	collectionName: string,
): Promise<ContextCollection | undefined> {
	const collections = await getContextCollections.call(this);

	return collections.find((collection) => collection.name === collectionName);
}

/** Only to-many relations expose list and count on the Gateway API. */
export function isToManyRelation(field: ContextField): boolean {
	return field.relationship === 'HasMany' || field.relationship === 'BelongsToMany';
}

export function splitList(value: string): string[] {
	return value
		.split(',')
		.map((item) => item.trim())
		.filter((item) => item.length > 0);
}
