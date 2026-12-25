import type { OpenRouterEndpoint } from '../../domain.objects/OpenRouterEndpoint';

/**
 * .what = the host tags of a set of endpoints, in their order
 * .why = openrouter admits hosts by tag (`provider.only`), a fault names them by tag, and each
 *        machine-learned record (json-ignored, cache-flagged) is read per tag
 */
export const asEndpointTags = (input: {
  endpoints: OpenRouterEndpoint[];
}): string[] => input.endpoints.map((endpoint) => endpoint.tag);
