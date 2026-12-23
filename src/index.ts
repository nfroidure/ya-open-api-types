import { type JsonValue } from 'type-fest';
import {
  type ExpressiveJSONSchema,
  type JSONSchema,
} from 'ya-json-schema-types';
import { YError } from 'yerror';
import {
  PATH_SEPARATOR,
  type OpenAPIPath,
  isValidOpenAPIPath,
  PATH_ITEM_METHODS,
  type OpenAPIMethod,
  isValidOpenAPIMethod,
} from './lib.js';
import { cleanup, fragmentIsPointer, parseReference } from 'ya-json-schema-lib';
import { fail, ok, type Result, unwrap } from 'zresult';
import { get } from 'ya-json-pointer';
import fastURI from 'fast-uri';

// Required since Fast URI is still CommonJS...
// See https://github.com/fastify/fast-uri/issues/246
const { equal } = fastURI;

export {
  PATH_SEPARATOR,
  type OpenAPIPath,
  isValidOpenAPIPath,
  PATH_ITEM_METHODS,
  type OpenAPIMethod,
  isValidOpenAPIMethod,
};

declare module 'yerror' {
  interface YErrorRegistry {
    /** Thrown when an Open API path is invalid  */
    E_OPEN_API_BAD_PATH: [path: string];
    /** Thrown when an Open API method is invalid  */
    E_OPEN_API_BAD_METHOD: [path: string, method: string];
    /** Thrown when an Open API operation ahs no id  */
    E_OPEN_API_NO_OPERATION_ID: [path: string, method: string];
  }
}

/**
 * Default generic types matching specification extensions
 */
export type OpenAPIExtension = Record<`x-${string}`, JsonValue>;
/** Branded type for strings that may contain common mark syntax */
export type OpenAPIDescription = string & {
  _type?: 'oas:description';
};
/** Branded type for media types */
export type OpenAPIMediaTypeValue = string & {
  _type?: 'oas:media-type';
};
/** Branded type for path templates */
export type OpenAPIPathTemplate = string & {
  _type?: 'oas:path-template';
};
/** Branded type for urls */
export type OpenAPIURL = string & {
  _type?: 'oas:url';
};
/** Branded type for expressions */
export type OpenAPIExpression = string & {
  _type?: 'oas:expression';
};
/** Branded type for email */
export type OpenAPIEmail = string & {
  _type?: 'oas:email';
};
/** Branded type for status codes */
export type OpenAPIStatusCode = number & {
  _type?: 'oas:status-code';
};
export type OpenAPIExample<T extends JsonValue = JsonValue> = {
  summary?: string;
  description?: OpenAPIDescription;
} & (
  | {
      value: T;
    }
  | {
      externalValue: string;
    }
);
export type OpenAPIExternalDocumentation<X extends OpenAPIExtension> = {
  url: OpenAPIURL;
  description?: OpenAPIDescription;
} & X;
export type OpenAPITag<X extends OpenAPIExtension> = {
  name: string;
  description?: OpenAPIDescription;
  externalDocs?: OpenAPIExternalDocumentation<X>;
} & X;
export type OpenAPIContact<X extends OpenAPIExtension> = {
  name?: string;
  url?: OpenAPIURL;
  email?: OpenAPIEmail;
} & X;
export type OpenAPILicense<X extends OpenAPIExtension> = {
  name?: string;
  identifier?: string;
  url?: OpenAPIURL;
} & X;
export type OpenAPIInfo<X extends OpenAPIExtension> = {
  title: string;
  summary?: string;
  description?: OpenAPIDescription;
  termsOfService?: string;
  contact?: OpenAPIContact<X>;
  license?: OpenAPILicense<X>;
  version: string;
} & X;
export type OpenAPIServerVariable<X extends OpenAPIExtension> = {
  enum?: string[];
  default: string;
  description?: OpenAPIDescription;
} & X;
export type OpenAPIServer<X extends OpenAPIExtension> = {
  url: OpenAPIURL;
  description?: OpenAPIDescription;
  variables?: Record<string, OpenAPIServerVariable<X>>;
} & X;
export type OpenAPIReferenceable<D, X extends OpenAPIExtension> =
  | OpenAPIHeader<D, X>
  | OpenAPIResponse<D, X>
  | OpenAPIRequestBody<D, X>
  | OpenAPIParameter<D, X>
  | OpenAPIPathItem<D, X>
  | OpenAPIMediaType<D, X>
  | OpenAPIExample
  | OpenAPILink<X>
  | OpenAPICallback<D, X>
  | OpenAPISecurityScheme<X>
  | D;
export interface OpenAPIReference<
  T extends OpenAPIReferenceable<unknown, OpenAPIExtension>,
> {
  $ref: string;
  _targetType?: T;
}
export type OpenAPIEncoding<D, X extends OpenAPIExtension> = {
  contentType?: string;
  headers?: Record<
    string,
    OpenAPIReference<OpenAPIHeader<D, X>> | OpenAPIHeader<D, X>
  >;
  style?: string;
  explode?: boolean;
  allowReserved?: boolean;
} & X;
export type OpenAPIMediaType<D, X extends OpenAPIExtension> = {
  schema?: D;
  example?: JsonValue;
  examples?: JsonValue[];
  encoding?: Record<string, OpenAPIEncoding<D, X>>;
} & X;
export type OpenAPIResponses<D, X extends OpenAPIExtension> = Record<
  string,
  OpenAPIResponse<D, X> | OpenAPIReference<OpenAPIResponse<D, X>>
> &
  X;
export type OpenAPIResponse<D, X extends OpenAPIExtension> = {
  description?: OpenAPIDescription;
  headers?: Record<
    string,
    OpenAPIReference<OpenAPIHeader<D, X>> | OpenAPIHeader<D, X>
  >;
  links?: Record<string, OpenAPILink<X> | OpenAPIReference<OpenAPILink<X>>>;
  content?: Record<string, OpenAPIMediaType<D, X>>;
} & X;
export type OpenAPIParameter<D, X extends OpenAPIExtension> = {
  name: string;
  description?: OpenAPIDescription;
  deprecated?: boolean;
  allowEmptyValue?: boolean;
} & (
  | {
      in: 'query' | 'querystring' | 'header' | 'cookie';
      required?: boolean;
    }
  | {
      in: 'path';
      required: true;
    }
) &
  (
    | {
        schema: D;
        style?:
          | 'matrix'
          | 'label'
          | 'simple'
          | 'form'
          | 'spaceDelimited'
          | 'pipeDelimited'
          | 'deepObject';
        explode?: boolean;
        allowReserved?: boolean;
        example?: JsonValue;
        examples?: Record<
          string,
          OpenAPIExample | OpenAPIReference<OpenAPIExample>
        >;
      }
    | {
        content: Record<string, OpenAPIMediaType<D, X>>;
      }
  ) &
  X;
export type OpenAPIRequestBody<D, X extends OpenAPIExtension> = {
  description?: OpenAPIDescription;
  content: Record<string, OpenAPIMediaType<D, X>>;
  required?: boolean;
} & X;
export type OpenAPIHeader<D, X extends OpenAPIExtension> = {
  description?: OpenAPIDescription;
  required?: boolean;
  deprecated?: boolean;
} & (
  | {
      schema: D;
      style?: 'simple';
      explode?: boolean;
      allowReserved?: boolean;
      example?: JsonValue;
      examples?: Record<
        string,
        OpenAPIExample | OpenAPIReference<OpenAPIExample>
      >;
    }
  | {
      content: Record<string, OpenAPIMediaType<D, X>>;
    }
) &
  X;
export type OpenAPIOAuthFlow<X extends OpenAPIExtension, F extends string> = {
  refreshUrl?: OpenAPIURL;
  scopes: Record<string, string>;
} & (F extends 'implicit' | 'authorizationCode'
  ? {
      authorizationUrl: OpenAPIURL;
    }
  : {
      authorizationUrl?: OpenAPIURL;
    }) &
  (F extends 'password' | 'clientCredentials' | 'authorizationCode'
    ? {
        tokenUrl: OpenAPIURL;
      }
    : {
        tokenUrl?: OpenAPIURL;
      }) &
  X;
export interface OpenAPIOAuthFlows<X extends OpenAPIExtension> {
  implicit?: OpenAPIOAuthFlow<X, 'implicit'>;
  password?: OpenAPIOAuthFlow<X, 'password'>;
  clientCredentials?: OpenAPIOAuthFlow<X, 'clientCredentials'>;
  authorizationCode?: OpenAPIOAuthFlow<X, 'authorizationCode'>;
}
export type OpenAPISecurityRequirement = Record<string, string[]>;
export type OpenAPISecurityScheme<X extends OpenAPIExtension> = {
  description?: OpenAPIDescription;
  type: string;
} & (
  | {
      type: 'apiKey';
      name: string;
      in: 'query' | 'header' | 'cookie';
    }
  | ({
      type: 'http';
    } & (
      | {
          scheme: 'bearer';
          bearerFormat?: string;
        }
      | {
          scheme: string;
        }
    ))
  | {
      type: 'mutualTLS';
    }
  | {
      type: 'oauth2';
      flows: OpenAPIOAuthFlows<X>;
    }
  | {
      type: 'openIdConnect';
      openIdConnectUrl: string;
    }
) &
  X;
export type OpenAPILink<X extends OpenAPIExtension> = (
  | {
      operationRef?: string;
    }
  | {
      operationId?: string;
    }
) & {
  parameters?: Record<string, JsonValue | OpenAPIExpression>;
  requestBody?: JsonValue | OpenAPIExpression;
  description?: OpenAPIDescription;
  server?: OpenAPIServer<X>;
} & X;
export type OpenAPICallback<D, X extends OpenAPIExtension> = Record<
  OpenAPIExpression,
  OpenAPIPathItem<D, X>
> &
  X;
export type OpenAPIPathItem<D, X extends OpenAPIExtension> = {
  $ref?: string;
  summary?: string;
  description?: string;
  additionalOperations?: Record<string, OpenAPIOperation<D, X>>;
  servers?: OpenAPIServer<X>[];
  parameters?: (
    OpenAPIParameter<D, X> | OpenAPIReference<OpenAPIParameter<D, X>>
  )[];
} & Partial<Record<OpenAPIMethod, OpenAPIOperation<D, X>>> &
  X;
export type OpenAPIOperation<D, X extends OpenAPIExtension> = {
  tags?: string[];
  summary?: string;
  description?: OpenAPIDescription;
  externalDocs?: OpenAPIExternalDocumentation<X>;
  operationId?: string;
  parameters?: (
    OpenAPIParameter<D, X> | OpenAPIReference<OpenAPIParameter<D, X>>
  )[];
  requestBody?:
    OpenAPIRequestBody<D, X> | OpenAPIReference<OpenAPIRequestBody<D, X>>;
  responses?: OpenAPIResponses<D, X>;
  callbacks?: Record<
    string,
    OpenAPICallback<D, X> | OpenAPIReference<OpenAPICallback<D, X>>
  >;
  deprecated?: boolean;
  security?: OpenAPISecurityRequirement[];
  servers?: OpenAPIServer<X>[];
} & X;
export type OpenAPIComponents<D, X extends OpenAPIExtension> = {
  schemas?: Record<string, D>;
  responses?: Record<
    string,
    OpenAPIResponse<D, X> | OpenAPIReference<OpenAPIResponse<D, X>>
  >;
  parameters?: Record<
    string,
    OpenAPIParameter<D, X> | OpenAPIReference<OpenAPIParameter<D, X>>
  >;
  examples?: Record<string, OpenAPIExample | OpenAPIReference<OpenAPIExample>>;
  requestBodies?: Record<
    string,
    OpenAPIRequestBody<D, X> | OpenAPIReference<OpenAPIRequestBody<D, X>>
  >;
  headers?: Record<
    string,
    OpenAPIHeader<D, X> | OpenAPIReference<OpenAPIHeader<D, X>>
  >;
  securitySchemes?: Record<
    string,
    OpenAPISecurityScheme<X> | OpenAPIReference<OpenAPISecurityScheme<X>>
  >;
  links?: Record<string, OpenAPILink<X> | OpenAPIReference<OpenAPILink<X>>>;
  callbacks?: Record<
    string,
    OpenAPICallback<D, X> | OpenAPIReference<OpenAPICallback<D, X>>
  >;
  pathItems?: Record<string, OpenAPIPathItem<D, X>>;
} & X;

export type OpenAPIPaths<D, X extends OpenAPIExtension> = Record<
  OpenAPIPath,
  OpenAPIPathItem<D, X>
>;

/** Open API types for the 3.2 specification */
export interface OpenAPI<
  D = JSONSchema,
  X extends OpenAPIExtension = OpenAPIExtension,
> {
  openapi: '3.1' | '3.1.0' | '3.1.1' | '3.2';
  info: OpenAPIInfo<X>;
  jsonSchemaDialect?: string;
  servers?: OpenAPIServer<X>[];
  paths?: OpenAPIPaths<D, X>;
  webhooks?: Record<string, OpenAPIPathItem<D, X>>;
  components?: OpenAPIComponents<D, X>;
  security?: OpenAPISecurityRequirement[];
  tags?: OpenAPITag<X>[];
  externalDocs?: OpenAPIExternalDocumentation<X>;
}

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

export function pathItemToOperationMap<
  T extends OpenAPIPathItem<unknown, OpenAPIExtension>,
>(
  pathItem: T,
): Partial<
  Record<
    OpenAPIMethod,
    T extends OpenAPIPathItem<infer D, infer X> ? OpenAPIOperation<D, X> : never
  >
> {
  const operationMap: Partial<
    Record<
      OpenAPIMethod,
      T extends OpenAPIPathItem<infer D, infer X>
        ? OpenAPIOperation<D, X>
        : never
    >
  > = {};

  for (const method of PATH_ITEM_METHODS) {
    if (method in pathItem && pathItem[method]) {
      operationMap[method] = pathItem[method] as T extends OpenAPIPathItem<
        infer D,
        infer X
      >
        ? OpenAPIOperation<D, X>
        : never;
    }
  }

  return operationMap;
}

type ComponentType = keyof NonNullable<OpenAPI['components']>;

export const COMPONENTS_TYPES: ComponentType[] = [
  'schemas',
  'responses',
  'parameters',
  'examples',
  'requestBodies',
  'headers',
];

export async function cleanupOpenAPI<T extends OpenAPI>(api: T): Promise<T> {
  return unwrap(
    await cleanup(
      { baseURI: 'virtual:main' },
      COMPONENTS_TYPES.map((type) => `/components/${type}` as const),
      api as unknown as JsonValue,
      [
        {
          $ref: '#/paths',
        },
        { $ref: '#/webhooks' },
      ],
    ),
  ) as unknown as T;
}

export type SchemaPathItemLocation =
  | {
      path: OpenAPIPath;
    }
  | {
      webhookName: string;
    };
export type SchemaOperationLocation = SchemaPathItemLocation &
  (
    | {
        customMethod: string;
      }
    | {
        method: OpenAPIMethod;
      }
  ) & {
    callbacks?: {
      callbackName: string;
      callbackExpression: string;
    }[];
  };
export type SchemaSchemaLocation = (
  | SchemaOperationLocation
  | {
      components: 'schemas';
    }
) & { schemaName: string };
export type SchemaParameterLocation = (
  | SchemaPathItemLocation
  | SchemaOperationLocation
  | {
      components: 'parameters';
    }
) & {
  parameterName: string;
};
export type SchemaHeaderLocation = (
  | SchemaOperationLocation
  | {
      components: 'headers';
    }
) & {
  headerName: string;
};
export type SchemaResponseLocation = (
  | SchemaOperationLocation
  | {
      components: 'responses';
    }
) & {
  responseName: string;
  responseType: string;
};
export type SchemaRequestBodyLocation = (
  | SchemaOperationLocation
  | {
      components: 'requestBodies';
    }
) & {
  requestBodyName: string;
  requestBodyType: string;
};
export type SchemaLocation =
  | SchemaSchemaLocation
  | SchemaParameterLocation
  | SchemaHeaderLocation
  | SchemaResponseLocation
  | SchemaRequestBodyLocation;

/**
 * In order to build validators from all schemas,
 * we often need to collect each schemas of an API.
 */
export function collectAPISchemas<T extends JSONSchema>(
  API: OpenAPI<T>,
): Result<
  {
    schema: T;
    location: SchemaLocation;
  }[],
  | YError<'E_OPEN_API_BAD_PATH'>
  | YError<'E_OPEN_API_BAD_METHOD'>
  | YError<'E_OPEN_API_NO_OPERATION_ID'>
> {
  const headersResult = collectHeadersSchemas(
    { components: 'headers' },
    API?.components?.headers,
  );
  const parametersResult = collectParametersSchemas(
    { components: 'parameters' },
    Object.values(API?.components?.parameters || {}),
  );
  const requestBodiesResult = collectRequestBodiesSchemas(
    { components: 'requestBodies' },
    API?.components?.requestBodies,
  );
  const responsesResult = collectResponsesSchemas(
    { components: 'responses' },
    API?.components?.responses,
  );
  const pathsResult = collectPathsSchemas(API?.paths || {});
  const webhooksResult = collectWebHooksSchemas(API?.webhooks || {});

  return !headersResult.ok
    ? headersResult
    : !parametersResult.ok
      ? parametersResult
      : !requestBodiesResult.ok
        ? requestBodiesResult
        : !responsesResult.ok
          ? responsesResult
          : !pathsResult.ok
            ? pathsResult
            : !webhooksResult.ok
              ? webhooksResult
              : ok([
                  ...(API?.components?.schemas
                    ? Object.keys(API.components.schemas).map((schemaName) => ({
                        schema: API.components?.schemas?.[schemaName] as T,
                        location: {
                          components: 'schemas',
                          schemaName,
                        } as SchemaLocation,
                      }))
                    : []),
                  ...headersResult.value,
                  ...parametersResult.value,
                  ...requestBodiesResult.value,
                  ...responsesResult.value,
                  ...pathsResult.value,
                  ...webhooksResult.value,
                ]);
}

export function collectPathsSchemas<T extends JSONSchema>(
  paths: NonNullable<OpenAPI<T>['paths']>,
): Result<
  {
    schema: T;
    location: SchemaLocation;
  }[],
  | YError<'E_OPEN_API_BAD_PATH'>
  | YError<'E_OPEN_API_BAD_METHOD'>
  | YError<'E_OPEN_API_NO_OPERATION_ID'>
> {
  const schemas: {
    schema: T;
    location: SchemaLocation;
  }[] = [];

  for (const path in paths) {
    if (!isValidOpenAPIPath(path)) {
      return fail('E_OPEN_API_BAD_PATH', [path]);
    }

    const parametersResult = collectParametersSchemas(
      {
        path,
      },
      paths[path].parameters,
    );

    if (!parametersResult.ok) {
      return parametersResult;
    }
    schemas.push(...parametersResult.value);
    const pathItemResult = collectPathItemSchemas(
      {
        path,
      },
      paths[path],
    );

    if (!pathItemResult.ok) {
      return pathItemResult;
    }
    schemas.push(...pathItemResult.value);
  }

  return ok(schemas);
}

export function collectWebHooksSchemas<T extends JSONSchema>(
  webhooks: NonNullable<OpenAPI<T>['webhooks']>,
): Result<
  {
    schema: T;
    location: SchemaLocation;
  }[],
  | YError<'E_OPEN_API_BAD_PATH'>
  | YError<'E_OPEN_API_BAD_METHOD'>
  | YError<'E_OPEN_API_NO_OPERATION_ID'>
> {
  const schemas: {
    schema: T;
    location: SchemaLocation;
  }[] = [];

  for (const webhookName in webhooks) {
    const parametersResult = collectParametersSchemas(
      {
        webhookName,
      },
      webhooks[webhookName].parameters,
    );

    if (!parametersResult.ok) {
      return parametersResult;
    }

    schemas.push(...parametersResult.value);

    const pathItemResult = collectPathItemSchemas(
      {
        webhookName,
      },
      webhooks[webhookName],
    );

    if (!pathItemResult.ok) {
      return pathItemResult;
    }
    schemas.push(...pathItemResult.value);
  }

  return ok(schemas);
}

export function collectPathItemSchemas<T extends JSONSchema>(
  location: SchemaPathItemLocation,
  pathItem: NonNullable<NonNullable<OpenAPI<T>['paths']>[OpenAPIPath]>,
): Result<
  {
    schema: T;
    location: SchemaLocation;
  }[],
  | YError<'E_OPEN_API_BAD_PATH'>
  | YError<'E_OPEN_API_BAD_METHOD'>
  | YError<'E_OPEN_API_NO_OPERATION_ID'>
> {
  const schemas: {
    schema: T;
    location: SchemaLocation;
  }[] = [];

  for (const method in pathItemToOperationMap(pathItem)) {
    if (!isValidOpenAPIMethod(method)) {
      return fail('E_OPEN_API_BAD_METHOD', [
        'path' in location ? location.path : location.webhookName,
        method,
      ]);
    }

    const operation = pathItem[method];
    const operationId = operation?.operationId;

    if (!operationId) {
      return fail('E_OPEN_API_NO_OPERATION_ID', [
        'path' in location ? location.path : location.webhookName,
        method,
      ]);
    }

    const result = collectOperationSchemas<T>(
      { ...location, method },
      operation,
    );

    if (!result.ok) {
      return result;
    }

    schemas.push(...result.value);
  }

  if (pathItem.additionalOperations) {
    for (const customMethod in pathItem.additionalOperations) {
      const operation = pathItem.additionalOperations[customMethod];
      const operationId = operation?.operationId;

      if (!operationId) {
        return fail('E_OPEN_API_NO_OPERATION_ID', [
          'path' in location ? location.path : location.webhookName,
          customMethod,
        ]);
      }

      const result = collectOperationSchemas<T>(
        { ...location, customMethod },
        operation,
      );

      if (!result.ok) {
        return result;
      }

      schemas.push(...result.value);
    }
  }

  return ok(schemas);
}

export function collectOperationSchemas<T extends JSONSchema>(
  location: SchemaOperationLocation,
  operation: NonNullable<
    NonNullable<NonNullable<OpenAPI<T>['paths']>[OpenAPIPath]>[OpenAPIMethod]
  >,
): Result<
  {
    schema: T;
    location: SchemaLocation;
  }[],
  | YError<'E_OPEN_API_BAD_PATH'>
  | YError<'E_OPEN_API_BAD_METHOD'>
  | YError<'E_OPEN_API_NO_OPERATION_ID'>
> {
  const parametersSchemasResult = collectParametersSchemas(
    location,
    operation.parameters,
  );

  if (!parametersSchemasResult.ok) {
    return parametersSchemasResult;
  }

  const requestBodiesSchemasResult = operation.requestBody
    ? collectRequestBodiesSchemas(location, {
        body: operation.requestBody,
      })
    : ok([]);

  if (!requestBodiesSchemasResult.ok) {
    return requestBodiesSchemasResult;
  }

  const responsesSchemasResult = collectResponsesSchemas(
    location,
    operation.responses,
  );

  if (!responsesSchemasResult.ok) {
    return responsesSchemasResult;
  }

  const callbacksSchemasResult = operation.callbacks
    ? collectOperationCallbacksSchemas(location, operation.callbacks)
    : ok([]);

  if (!callbacksSchemasResult.ok) {
    return callbacksSchemasResult;
  }

  return ok([
    ...parametersSchemasResult.value,
    ...requestBodiesSchemasResult.value,
    ...responsesSchemasResult.value,
    ...callbacksSchemasResult.value,
  ]);
}

export function collectOperationCallbacksSchemas<T extends JSONSchema>(
  location: SchemaOperationLocation,
  callbacks: NonNullable<
    NonNullable<
      NonNullable<NonNullable<OpenAPI<T>['paths']>[OpenAPIPath]>[OpenAPIMethod]
    >['callbacks']
  >,
): Result<
  {
    schema: T;
    location: SchemaLocation;
  }[],
  | YError<'E_OPEN_API_BAD_PATH'>
  | YError<'E_OPEN_API_BAD_METHOD'>
  | YError<'E_OPEN_API_NO_OPERATION_ID'>
> {
  const schemas: {
    schema: T;
    location: SchemaLocation;
  }[] = [];

  for (const callbackName in callbacks) {
    const callback = callbacks[callbackName];

    if ('$ref' in callback) {
      continue;
    }
    for (const callbackExpression in callback) {
      const result = collectPathItemSchemas(
        {
          ...location,
          callbacks: [
            {
              callbackName,
              callbackExpression,
            },
          ],
        } as SchemaOperationLocation,
        callback[callbackExpression],
      );
      if (!result.ok) {
        return result;
      }
      schemas.push(...result.value);
    }
  }

  return ok(schemas);
}

export function collectParametersSchemas<T extends JSONSchema>(
  location: Omit<SchemaParameterLocation, 'parameterName'>,
  parameters: NonNullable<
    NonNullable<OpenAPI<T>['components']>['parameters']
  >[string][] = [],
): Result<
  {
    schema: T;
    location: SchemaLocation;
  }[],
  never
> {
  const schemas: {
    schema: T;
    location: SchemaLocation;
  }[] = [];

  for (const parameter of parameters) {
    if ('$ref' in parameter) {
      continue;
    }

    if ('schema' in parameter) {
      schemas.push({
        location: {
          ...location,
          parameterName: parameter.name,
        } as SchemaParameterLocation,
        schema: parameter.schema,
      });
    }
  }

  return ok(schemas);
}

export function collectHeadersSchemas<T extends JSONSchema>(
  location: Omit<SchemaHeaderLocation, 'headerName'>,
  headers: NonNullable<NonNullable<OpenAPI<T>['components']>['headers']> = {},
): Result<
  {
    schema: T;
    location: SchemaLocation;
  }[],
  never
> {
  const schemas: {
    schema: T;
    location: SchemaLocation;
  }[] = [];

  for (const headerName in headers) {
    const header = headers[headerName];

    if ('$ref' in header) {
      continue;
    }

    if ('schema' in header) {
      schemas.push({
        location: {
          ...location,
          headerName,
        } as SchemaHeaderLocation,
        schema: header.schema,
      });
    }
  }

  return ok(schemas);
}

export function collectRequestBodiesSchemas<T extends JSONSchema>(
  location: Omit<
    SchemaRequestBodyLocation,
    'requestBodyName' | 'requestBodyType'
  >,
  requestBodies: NonNullable<
    NonNullable<OpenAPI<T>['components']>['requestBodies']
  > = {},
): Result<
  {
    schema: T;
    location: SchemaLocation;
  }[],
  never
> {
  const schemas: {
    schema: T;
    location: SchemaLocation;
  }[] = [];

  for (const requestBodyName in requestBodies) {
    const requestBody = requestBodies[requestBodyName];

    if ('$ref' in requestBody) {
      continue;
    }

    for (const requestBodyType in requestBody.content) {
      const requestBodyContent = requestBody.content[requestBodyType];

      if (
        !requestBodyContent ||
        !('schema' in requestBodyContent) ||
        typeof requestBodyContent.schema === 'undefined'
      ) {
        continue;
      }

      schemas.push({
        location: {
          ...location,
          requestBodyName,
          requestBodyType,
        } as SchemaRequestBodyLocation,
        schema: requestBodyContent.schema,
      });
    }
  }
  return ok(schemas);
}

export function collectResponsesSchemas<T extends JSONSchema>(
  location: Omit<SchemaResponseLocation, 'responseName' | 'responseType'>,
  responses: NonNullable<
    NonNullable<OpenAPI<T>['components']>['responses']
  > = {},
): Result<
  {
    schema: T;
    location: SchemaLocation;
  }[],
  never
> {
  const schemas: {
    schema: T;
    location: SchemaLocation;
  }[] = [];

  for (const responseName in responses) {
    const response = responses[responseName];

    if ('$ref' in response) {
      continue;
    }

    for (const responseType in response.content) {
      const responseContent = response.content[responseType];

      if (
        !responseContent ||
        !('schema' in responseContent) ||
        typeof responseContent.schema === 'undefined'
      ) {
        continue;
      }

      schemas.push({
        location: {
          ...location,
          responseName,
          responseType,
        } as SchemaResponseLocation,
        schema: responseContent.schema,
      });
    }
  }
  return ok(schemas);
}
