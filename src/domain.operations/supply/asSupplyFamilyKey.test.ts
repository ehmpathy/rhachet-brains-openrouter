import { asSupplyFamilyKey } from './asSupplyFamilyKey';

const MODEL = 'deepseek/deepseek-v4.1-flash';
const SECRET = 'sk-test-secret';

/**
 * .what = the family key of one user message, on the default model and secret
 * .why = most cases vary only the message
 */
const keyOf = (input: { content: string }) =>
  asSupplyFamilyKey({
    model: MODEL,
    request: { messages: [{ role: 'user', content: input.content }] },
    secret: SECRET,
  });

/**
 * .what = a message whose serialized form shares exactly `chars` chars with its twin, then diverges
 * .why = the boundary is on the serialized messages, so the fixture lands the
 *        divergence at a known offset of that string
 *
 * .note = `[{"role":"user","content":"` is 27 chars before the content begins
 */
const genPairDivergingAt = (input: { chars: number }) => {
  const shared = 'x'.repeat(input.chars - 27);
  return { a: `${shared}A tail`, b: `${shared}B tail` };
};

describe('asSupplyFamilyKey', () => {
  test('two asks that diverge past 4,096 chars of the serialized messages share a key', () => {
    const pair = genPairDivergingAt({ chars: 4096 });
    expect(keyOf({ content: pair.a })).toEqual(keyOf({ content: pair.b }));
  });

  test('two asks that diverge just inside 4,096 chars get two keys', () => {
    const pair = genPairDivergingAt({ chars: 4095 });
    expect(keyOf({ content: pair.a })).not.toEqual(keyOf({ content: pair.b }));
  });

  test('one message head with two response schemas gets two keys', () => {
    const messages = [{ role: 'user' as const, content: 'x'.repeat(5000) }];
    const keyWith = (name: string) =>
      asSupplyFamilyKey({
        model: MODEL,
        request: {
          messages,
          response_format: {
            type: 'json_schema',
            json_schema: { name, schema: { type: 'object' } },
          },
        },
        secret: SECRET,
      });
    expect(keyWith('a')).not.toEqual(keyWith('b'));
  });

  test('one message head with and without tools gets two keys', () => {
    const messages = [{ role: 'user' as const, content: 'x'.repeat(5000) }];
    const keyBare = asSupplyFamilyKey({
      model: MODEL,
      request: { messages },
      secret: SECRET,
    });
    const keyTooled = asSupplyFamilyKey({
      model: MODEL,
      request: {
        messages,
        tools: [
          { type: 'function', function: { name: 'look', parameters: {} } },
        ],
      },
      secret: SECRET,
    });
    expect(keyBare).not.toEqual(keyTooled);
  });

  test('one head on two models gets two keys', () => {
    const request = { messages: [{ role: 'user' as const, content: 'hi' }] };
    expect(
      asSupplyFamilyKey({ model: MODEL, request, secret: SECRET }),
    ).not.toEqual(
      asSupplyFamilyKey({ model: 'z-ai/glm-5.3', request, secret: SECRET }),
    );
  });

  test('one head under two secrets gets two keys, so a reader cannot confirm a guessed prompt', () => {
    const request = { messages: [{ role: 'user' as const, content: 'hi' }] };
    expect(
      asSupplyFamilyKey({ model: MODEL, request, secret: 'sk-a' }),
    ).not.toEqual(asSupplyFamilyKey({ model: MODEL, request, secret: 'sk-b' }));
  });

  test('the key holds no prompt text and no secret', () => {
    const key = keyOf({ content: 'secret-plan' });
    expect(key).toMatch(/^fam_[0-9a-f]{32}$/);
    expect(key).not.toContain('secret');
  });
});
