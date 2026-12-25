import { asOpenRouterChatRequest } from './asOpenRouterChatRequest';

const REQUEST = {
  model: 'deepseek/deepseek-v4.1-flash',
  messages: [{ role: 'user' as const, content: 'hi' }],
  max_tokens: 16,
};

describe('asOpenRouterChatRequest', () => {
  test('it adds the family as session_id', () => {
    expect(
      asOpenRouterChatRequest({ request: REQUEST, family: 'fam_x' }).session_id,
    ).toEqual('fam_x');
  });

  test('it keeps every field of the request as given', () => {
    const { session_id: _, ...rest } = asOpenRouterChatRequest({
      request: REQUEST,
      family: 'fam_x',
    });
    expect(rest).toEqual(REQUEST);
  });

  test('it leaves the request it was given untouched', () => {
    asOpenRouterChatRequest({ request: REQUEST, family: 'fam_x' });
    expect(REQUEST).not.toHaveProperty('session_id');
  });
});
