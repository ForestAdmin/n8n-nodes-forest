import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeProperties,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

import {
	forestApiRequest,
	forestApiRequestAllItems,
	segment,
	splitList,
} from './GenericFunctions';
import * as listSearch from './listSearch';

const resourceLocator = (
	displayName: string,
	name: string,
	description: string,
	searchListMethod: string,
	dependsOn: string[],
): INodeProperties => ({
	displayName,
	name,
	type: 'resourceLocator',
	default: { mode: 'list', value: '' },
	required: true,
	description,
	typeOptions: { loadOptionsDependsOn: dependsOn },
	modes: [
		{
			displayName: 'From List',
			name: 'list',
			type: 'list',
			typeOptions: { searchListMethod, searchable: true },
		},
		{
			displayName: 'Name',
			name: 'name',
			type: 'string',
			placeholder: 'e.g. customers',
		},
	],
});

const READ_RESOURCES = ['record', 'relatedRecord'];

const queryOptions = (forList: boolean): INodeProperties[] => [
	{
		displayName: 'Filter (JSON)',
		name: 'filter',
		type: 'json',
		default: '',
		placeholder: '{ "field": "status", "operator": "Equal", "value": "active" }',
		description:
			'A Forest condition tree: a leaf { field, operator, value } or a branch { aggregator, conditions }',
	},
	{
		displayName: 'Search',
		name: 'search',
		type: 'string',
		default: '',
		description: "Full-text search, applied on top of the filter. Accepts 'column:value'.",
	},
	{
		displayName: 'Search in Related Collections',
		name: 'searchExtended',
		type: 'boolean',
		default: false,
		description: 'Whether to widen the search to every related collection',
	},
	...(forList
		? ([
				{
					displayName: 'Fields',
					name: 'projection',
					type: 'string',
					default: '',
					placeholder: 'e.g. email, status, createdAt',
					description:
						'Comma-separated fields of the collection to return. Leave empty to return every field.',
				},
				{
					displayName: 'Sort',
					name: 'sort',
					type: 'fixedCollection',
					typeOptions: { multipleValues: true },
					default: {},
					placeholder: 'Add Sort Rule',
					options: [
						{
							displayName: 'Rule',
							name: 'rule',
							values: [
								{
									displayName: 'Field',
									name: 'field',
									type: 'string',
									default: '',
								},
								{
									displayName: 'Direction',
									name: 'direction',
									type: 'options',
									options: [
										{ name: 'Ascending', value: 'asc' },
										{ name: 'Descending', value: 'desc' },
									],
									default: 'asc',
								},
							],
						},
					],
				},
			] as INodeProperties[])
		: []),
];

export class Forest implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Forest Admin',
		name: 'forest',
		icon: 'file:forest.svg',
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Read records and run actions in Forest Admin through the Forest Gateway API, with the permissions and audit trail of a service account',
		defaults: {
			name: 'Forest Admin',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'forestGatewayApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Action', value: 'action' },
					{ name: 'Record', value: 'record' },
					{ name: 'Related Record', value: 'relatedRecord' },
				],
				default: 'record',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['record'] } },
				options: [
					{
						name: 'Count',
						value: 'count',
						description: 'Count the records of a collection',
						action: 'Count records',
					},
					{
						name: 'Get Many',
						value: 'getAll',
						description: 'List the records of a collection',
						action: 'Get many records',
					},
				],
				default: 'getAll',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['relatedRecord'] } },
				options: [
					{
						name: 'Count',
						value: 'count',
						description: 'Count the records of a to-many relation',
						action: 'Count related records',
					},
					{
						name: 'Get Many',
						value: 'getAll',
						description: 'List the records of a to-many relation',
						action: 'Get many related records',
					},
				],
				default: 'getAll',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['action'] } },
				options: [
					{
						name: 'Execute',
						value: 'execute',
						description: 'Run a custom action',
						action: 'Execute an action',
					},
					{
						name: 'Get Form',
						value: 'getForm',
						description: 'Load the form of a custom action, with the values it would be run with',
						action: 'Get the form of an action',
					},
				],
				default: 'execute',
			},
			resourceLocator(
				'Collection',
				'collection',
				'The collection to operate on',
				'getCollections',
				[],
			),
			{
				...resourceLocator(
					'Relation',
					'relation',
					'The to-many relation to read',
					'getRelations',
					['collection.value'],
				),
				displayOptions: { show: { resource: ['relatedRecord'] } },
			},
			{
				displayName: 'Parent Record ID',
				name: 'parentId',
				type: 'string',
				default: '',
				required: true,
				description: 'The ID of the record whose related records to read',
				displayOptions: { show: { resource: ['relatedRecord'] } },
			},
			{
				...resourceLocator(
					'Action',
					'action',
					'The custom action of the collection',
					'getActions',
					['collection.value'],
				),
				displayOptions: { show: { resource: ['action'] } },
			},
			{
				displayName: 'Record IDs',
				name: 'recordIds',
				type: 'string',
				default: '',
				placeholder: 'e.g. 12, 13',
				description:
					'Comma-separated IDs of the records the action runs on. Leave empty for a global action.',
				displayOptions: { show: { resource: ['action'] } },
			},
			{
				displayName: 'Form Values (JSON)',
				name: 'values',
				type: 'json',
				default: '{}',
				description: 'The values of the action form fields, keyed by field name',
				displayOptions: { show: { resource: ['action'] } },
			},
			{
				displayName: 'Approval Request Message',
				name: 'approvalRequestMessage',
				type: 'string',
				default: '',
				description:
					'The message attached to the approval request when the action requires an approval',
				displayOptions: { show: { resource: ['action'], operation: ['execute'] } },
			},
			{
				displayName: 'Return All',
				name: 'returnAll',
				type: 'boolean',
				default: false,
				description: 'Whether to return all results or only up to a given limit',
				displayOptions: { show: { resource: READ_RESOURCES, operation: ['getAll'] } },
			},
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				typeOptions: { minValue: 1 },
				default: 50,
				description: 'Max number of results to return',
				displayOptions: {
					show: { resource: READ_RESOURCES, operation: ['getAll'], returnAll: [false] },
				},
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: { show: { resource: READ_RESOURCES, operation: ['getAll'] } },
				options: queryOptions(true),
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: { show: { resource: READ_RESOURCES, operation: ['count'] } },
				options: queryOptions(false),
			},
		],
	};

	methods = {
		listSearch,
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
			try {
				const resource = this.getNodeParameter('resource', itemIndex) as string;
				const operation = this.getNodeParameter('operation', itemIndex) as string;
				const collection = this.getNodeParameter('collection', itemIndex, '', {
					extractValue: true,
				}) as string;
				const collectionPath = `/${segment(collection)}`;

				let results: IDataObject[];

				if (resource === 'action') {
					results = [await runAction.call(this, itemIndex, operation, collectionPath)];
				} else if (resource === 'record' || resource === 'relatedRecord') {
					results = await readRecords.call(this, itemIndex, resource, operation, collectionPath);
				} else {
					throw new NodeOperationError(this.getNode(), `Unknown resource "${resource}"`, {
						itemIndex,
					});
				}

				// Wrap each record ourselves: returnJsonArray would take a record with a `json` column for
				// an already-wrapped item. Push one by one: spreading a Return All result into push() can
				// exceed the engine's argument limit.
				for (const json of results) {
					returnData.push({ json, pairedItem: { item: itemIndex } });
				}
			} catch (error) {
				if (this.continueOnFail()) {
					const { message, description } = error as NodeApiError;
					returnData.push({
						json: { error: description ? `${message}: ${description}` : message },
						pairedItem: { item: itemIndex },
					});
					continue;
				}

				// Both constructors return the error unchanged when it already has their type.
				if (error instanceof NodeApiError) {
					throw new NodeApiError(this.getNode(), error as unknown as JsonObject, { itemIndex });
				}

				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex });
			}
		}

		return [returnData];
	}
}

function parseJsonParameter(
	this: IExecuteFunctions,
	name: string,
	value: unknown,
	itemIndex: number,
): IDataObject | undefined {
	if (value === undefined || value === null || value === '') return undefined;
	if (typeof value === 'object') return value as IDataObject;

	try {
		return JSON.parse(String(value)) as IDataObject;
	} catch {
		throw new NodeOperationError(this.getNode(), `"${name}" is not valid JSON`, { itemIndex });
	}
}

async function readRecords(
	this: IExecuteFunctions,
	itemIndex: number,
	resource: string,
	operation: string,
	collectionPath: string,
): Promise<IDataObject[]> {
	const options = this.getNodeParameter('options', itemIndex, {}) as IDataObject;
	const body: IDataObject = {};

	const filter = parseJsonParameter.call(this, 'Filter', options.filter, itemIndex);
	if (filter) body.filter = filter;
	if (options.search) {
		body.search = options.search;
		if (options.searchExtended) body.searchExtended = true;
	}

	let basePath = collectionPath;
	if (resource === 'relatedRecord') {
		const relation = this.getNodeParameter('relation', itemIndex, '', {
			extractValue: true,
		}) as string;
		basePath = `${collectionPath}/relations/${segment(relation)}`;
		body.parentId = this.getNodeParameter('parentId', itemIndex) as string;
	}

	if (operation === 'count') {
		return [await forestApiRequest.call(this, 'POST', `${basePath}/count`, body)];
	}

	if (operation !== 'getAll') {
		throw new NodeOperationError(this.getNode(), `Unknown operation "${operation}"`, {
			itemIndex,
		});
	}

	const projection = splitList(String(options.projection ?? ''));
	if (projection.length > 0) body.projection = projection;

	const sortRules = ((options.sort as IDataObject | undefined)?.rule as IDataObject[]) ?? [];
	const sort = sortRules
		.filter((rule) => String(rule.field ?? '').trim() !== '')
		.map((rule) => ({ field: String(rule.field).trim(), direction: rule.direction }));
	if (sort.length > 0) body.sort = sort;

	const returnAll = this.getNodeParameter('returnAll', itemIndex) as boolean;
	const limit = returnAll ? undefined : (this.getNodeParameter('limit', itemIndex) as number);

	return await forestApiRequestAllItems.call(this, `${basePath}/list`, body, limit);
}

async function runAction(
	this: IExecuteFunctions,
	itemIndex: number,
	operation: string,
	collectionPath: string,
): Promise<IDataObject> {
	const action = this.getNodeParameter('action', itemIndex, '', { extractValue: true }) as string;
	const recordIds = splitList(this.getNodeParameter('recordIds', itemIndex, '') as string);
	const values = parseJsonParameter.call(
		this,
		'Form Values',
		this.getNodeParameter('values', itemIndex, '{}'),
		itemIndex,
	);

	const body: IDataObject = { recordIds };
	if (values && Object.keys(values).length > 0) body.values = values;

	const actionPath = `${collectionPath}/actions/${segment(action)}`;

	if (operation === 'getForm') {
		return await forestApiRequest.call(this, 'POST', `${actionPath}/form`, body);
	}

	if (operation === 'execute') {
		const message = this.getNodeParameter('approvalRequestMessage', itemIndex, '') as string;
		if (message) body.approvalRequestMessage = message;

		return await forestApiRequest.call(this, 'POST', `${actionPath}/execute`, body);
	}

	throw new NodeOperationError(this.getNode(), `Unknown operation "${operation}"`, { itemIndex });
}
