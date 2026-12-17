import type { ILoadOptionsFunctions, INodeListSearchResult } from 'n8n-workflow';

import { getContextCollection, getContextCollections, isToManyRelation } from './GenericFunctions';

function matchesFilter(name: string, filter?: string): boolean {
	return !filter || name.toLowerCase().includes(filter.toLowerCase());
}

function selectedCollection(ctx: ILoadOptionsFunctions): string {
	return (ctx.getNodeParameter('collection', '', { extractValue: true }) as string) ?? '';
}

export async function getCollections(
	this: ILoadOptionsFunctions,
	filter?: string,
): Promise<INodeListSearchResult> {
	const collections = await getContextCollections.call(this);

	return {
		results: collections
			.filter((collection) => matchesFilter(collection.name, filter))
			.map((collection) => ({ name: collection.name, value: collection.name })),
	};
}

export async function getRelations(
	this: ILoadOptionsFunctions,
	filter?: string,
): Promise<INodeListSearchResult> {
	const collectionName = selectedCollection(this);
	if (!collectionName) return { results: [] };

	const collection = await getContextCollection.call(this, collectionName);

	return {
		results: (collection?.fields ?? [])
			.filter((field) => isToManyRelation(field) && matchesFilter(field.field, filter))
			.map((field) => ({ name: `${field.field} (${field.relationship})`, value: field.field })),
	};
}

export async function getActions(
	this: ILoadOptionsFunctions,
	filter?: string,
): Promise<INodeListSearchResult> {
	const collectionName = selectedCollection(this);
	if (!collectionName) return { results: [] };

	const collection = await getContextCollection.call(this, collectionName);

	return {
		results: (collection?.actions ?? [])
			.filter((action) => matchesFilter(action.name, filter))
			.map((action) => ({ name: `${action.name} (${action.type})`, value: action.name })),
	};
}
