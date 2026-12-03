import createClient from 'openapi-fetch';
import type { paths } from './schema';

export type { paths, components } from './schema';

/**
 * Typed client for the Pillowfund API. Types are generated from the API's OpenAPI document
 * with `just gen-client`; don't edit `schema.d.ts` by hand.
 *
 * The app and the API share one origin, so the default base URL is the current origin.
 */
export function createApiClient(baseUrl = '') {
  return createClient<paths>({ baseUrl, credentials: 'same-origin' });
}

export type ApiClient = ReturnType<typeof createApiClient>;
