import { type JsonValue } from 'type-fest';
import { get } from 'ya-json-pointer';
import { fragmentIsPointer, parseReference } from 'ya-json-schema-lib';
import {
  type ExpressiveJSONSchema,
  type JSONSchema,
} from 'ya-json-schema-types';
import { type YError } from 'yerror';
import { fail, ok, type Result } from 'zresult';
import {
  type OpenAPI,
  type OpenAPIExtension,
  type OpenAPIReference,
  type OpenAPIReferenceable,
} from './types.js';
import fastURI from 'fast-uri';

// Required since Fast URI is still CommonJS...
// See https://github.com/fastify/fast-uri/issues/246
const { equal } = fastURI;

export async function ensureResolvedObject<
  T extends OpenAPI<unknown, OpenAPIExtension>,
  U extends
    OpenAPIReference<unknown> | OpenAPIReferenceable<unknown, OpenAPIExtension>,
>(
  root: T,
  object: U,
): Promise<
  Result<
    U extends OpenAPIReference<infer R> ? R : U,
    | YError<'E_BAD_REF_URI'>
    | YError<'E_JSON_POINTER_QUERY_FAILURE'>
    | YError<'E_JSON_POINTER_INVALID'>
    | YError<'E_JSON_POINTER_BAD_TOKEN'>
    | YError<'E_UNSUPPORTED_EXTERNAL_REF'>
    | YError<'E_UNSUPPORTED_FRAGMENT'>
  >
>;
export async function ensureResolvedObject<
  T extends OpenAPI<unknown, OpenAPIExtension>,
  U,
>(
  root: T,
  object: U,
): Promise<
  Result<
    T extends OpenAPI<infer D, infer X> ? OpenAPIReferenceable<D, X> : never,
    | YError<'E_BAD_REF_URI'>
    | YError<'E_JSON_POINTER_QUERY_FAILURE'>
    | YError<'E_JSON_POINTER_INVALID'>
    | YError<'E_JSON_POINTER_BAD_TOKEN'>
    | YError<'E_UNSUPPORTED_EXTERNAL_REF'>
    | YError<'E_UNSUPPORTED_FRAGMENT'>
  >
>;
export async function ensureResolvedObject<
  T extends ExpressiveJSONSchema,
  U extends ExpressiveJSONSchema,
>(
  root: T,
  object: U,
): Promise<
  Result<
    ExpressiveJSONSchema,
    | YError<'E_BAD_REF_URI'>
    | YError<'E_JSON_POINTER_QUERY_FAILURE'>
    | YError<'E_JSON_POINTER_INVALID'>
    | YError<'E_JSON_POINTER_BAD_TOKEN'>
    | YError<'E_UNSUPPORTED_EXTERNAL_REF'>
    | YError<'E_UNSUPPORTED_FRAGMENT'>
  >
>;
export async function ensureResolvedObject<
  T extends JSONSchema,
  U extends JSONSchema,
>(
  root: T,
  object: U,
): Promise<
  Result<
    JSONSchema,
    | YError<'E_BAD_REF_URI'>
    | YError<'E_JSON_POINTER_QUERY_FAILURE'>
    | YError<'E_JSON_POINTER_INVALID'>
    | YError<'E_JSON_POINTER_BAD_TOKEN'>
    | YError<'E_UNSUPPORTED_EXTERNAL_REF'>
    | YError<'E_UNSUPPORTED_FRAGMENT'>
  >
>;
export async function ensureResolvedObject<T extends object, U extends object>(
  root: T,
  object: U,
): Promise<unknown>;
export async function ensureResolvedObject<T extends object, U extends object>(
  root: T,
  node: U,
): Promise<
  Result<
    unknown,
    | YError<'E_BAD_REF_URI'>
    | YError<'E_JSON_POINTER_QUERY_FAILURE'>
    | YError<'E_JSON_POINTER_INVALID'>
    | YError<'E_JSON_POINTER_BAD_TOKEN'>
    | YError<'E_UNSUPPORTED_EXTERNAL_REF'>
    | YError<'E_UNSUPPORTED_FRAGMENT'>
    | YError<'E_CIRCULAR_REF'>
  >
> {
  const baseURI = 'virtual://main';
  const visitedRefs: string[] = [];
  let resolvedObject = node as JsonValue;

  while (
    typeof resolvedObject === 'object' &&
    resolvedObject !== null &&
    '$ref' in resolvedObject &&
    typeof resolvedObject.$ref === 'string'
  ) {
    if (visitedRefs.includes(resolvedObject.$ref)) {
      return fail('E_CIRCULAR_REF', [resolvedObject.$ref, visitedRefs]);
    }

    visitedRefs.push(resolvedObject.$ref);

    const parseResult = parseReference(resolvedObject.$ref, baseURI);

    if (!parseResult.ok) {
      return parseResult;
    }

    if (!equal(parseResult.value.uri, baseURI)) {
      return fail('E_UNSUPPORTED_EXTERNAL_REF', [resolvedObject.$ref]);
    }

    const fragment = parseResult.value.fragment;

    if (!fragmentIsPointer(fragment)) {
      return fail('E_UNSUPPORTED_FRAGMENT', [resolvedObject.$ref]);
    }

    const lookupResult = get(root as JsonValue, fragment);

    if (!lookupResult.ok) {
      return lookupResult;
    }

    resolvedObject = lookupResult.value;
  }

  return ok(resolvedObject as unknown as T);
}
