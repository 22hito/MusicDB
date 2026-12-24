/** Ключі кешу запитів. Без React: сервер сайту кладе дані під ті самі ключі, за якими їх шукають хуки. */
import type { EndpointDef, EndpointInput } from "@musicdb/contracts/client";

export const keyOf = (e: EndpointDef) => `${e.method} ${e.path}`;

export function queryKey<E extends EndpointDef>(e: E, input?: EndpointInput<E>) {
  return [keyOf(e), input?.params ?? null, input?.query ?? null] as const;
}

/** Нескінченний список має окремий ключ: дані в ньому лежать сторінками. */
export const infiniteKey = <E extends EndpointDef>(e: E, input?: EndpointInput<E>) =>
  [...queryKey(e, input), "infinite"] as const;
