import { type JSONSchema } from 'ya-json-schema-types';
import { fail, ok, type Result } from 'zresult';
import { type OpenAPI } from './types.js';
import { type YError } from 'yerror';
import {
  isValidOpenAPIMethod,
  isValidOpenAPIPath,
  type OpenAPIMethod,
  type OpenAPIPath,
  pathItemToOperationMap,
} from './utils.js';

export interface OpenAPISchemasErrorRegistry {
  /** Thrown when an Open API path is invalid  */
  E_OPEN_API_BAD_PATH: [path: string];

  /** Thrown when an Open API method is invalid  */
  E_OPEN_API_BAD_METHOD: [path: string, method: string];

  /** Thrown when an Open API operation ahs no id  */
  E_OPEN_API_NO_OPERATION_ID: [path: string, method: string];
}

declare module 'yerror' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface YErrorRegistry extends OpenAPISchemasErrorRegistry {}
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
