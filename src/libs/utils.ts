import {
  type OpenAPIExtension,
  type OpenAPIOperation,
  type OpenAPIPathItem,
} from './types.js';

export const PATH_SEPARATOR = '/';

export function isValidOpenAPIPath(path: string): path is OpenAPIPath {
  return path.startsWith(PATH_SEPARATOR);
}

export type OpenAPIPath = `${typeof PATH_SEPARATOR}${string}`;

export const PATH_ITEM_METHODS = [
  'get',
  'put',
  'post',
  'delete',
  'options',
  'head',
  'patch',
  'trace',
  'query',
] as const;

export type OpenAPIMethod = (typeof PATH_ITEM_METHODS)[number];

export function isValidOpenAPIMethod(method: string): method is OpenAPIMethod {
  return PATH_ITEM_METHODS.includes(method as OpenAPIMethod);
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
