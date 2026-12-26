import { ok, type Result } from 'zresult';
import { type OpenAPI } from './types.js';
import { cleanup } from 'ya-json-schema-lib/libs/cleanup.js';
import { COMPONENTS_TYPES } from './constants.js';
import { type JsonValue } from 'type-fest';
import { type YError } from 'yerror';

export async function cleanupOpenAPI<T extends OpenAPI>(api: T) {
  if (!('paths' in api) && !('webhooks' in api)) {
    return ok(api);
  }

  return (await cleanup(
    { baseURI: 'virtual:main' },
    COMPONENTS_TYPES.map((type) => `/components/${type}` as const),
    api as unknown as JsonValue,
    [
      ...('paths' in api
        ? [
            {
              $ref: '#/paths',
            },
          ]
        : []),
      ...('webhooks' in api
        ? [
            {
              $ref: '#/webhooks',
            },
          ]
        : []),
    ],
  )) as unknown as Result<
    T,
    | YError<'E_BAD_REF_URI'>
    | YError<'E_UNSUPPORTED_FRAGMENT'>
    | YError<'E_UNSUPPORTED_EXTERNAL_REF'>
    | YError<'E_JSON_POINTER_BAD_TOKEN'>
    | YError<'E_JSON_POINTER_INVALID'>
    | YError<'E_JSON_POINTER_QUERY_FAILURE'>
  >;
}
