/**
 * .what = live probe 3: (a) does the floor pick `relace` cache on any tier model;
 *         (b) over an admitted set of several hosts, does openrouter keep a
 *         family of asks on one host — with a session_id, and without
 * .why = groundwork for 1.vision: whether `session_id` is the lever when the
 *        walk admits a set, and whether the floor pick ever caches
 *
 * usage: node research.cache-session.v2026_10_07.js > out.json
 */
const { keyrack } = require('rhachet/keyrack');

keyrack.source({ env: 'test', owner: 'ehmpath', mode: 'lenient' });
const KEY = process.env.OPENROUTER_API_KEY;
if (!KEY) throw new Error('OPENROUTER_API_KEY absent; unlock keyrack');
const BASE = 'https://openrouter.ai/api/v1';

const ask = async (input) => {
  const res = await fetch(`${BASE}/chat/completions`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${KEY}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: input.model,
      messages: [
        { role: 'system', content: input.prefix },
        { role: 'user', content: input.question },
      ],
      max_tokens: 16,
      ...(input.sessionId ? { session_id: input.sessionId } : {}),
      provider: input.provider,
    }),
  });
  const body = await res.json();
  return {
    status: res.status,
    provider: body.provider ?? null,
    error: body.error?.message?.slice(0, 120) ?? null,
    prompt: body.usage?.prompt_tokens ?? null,
    cached: body.usage?.prompt_tokens_details?.cached_tokens ?? null,
    cost: body.usage?.cost ?? null,
  };
};

const asPrefix = (salt) =>
  [
    `run ${salt}. you are a careful reviewer of typescript code.`,
    ...Array.from(
      { length: 400 },
      (_, i) =>
        `rule ${i}: a procedure named rule${i} must declare its input as one object, its context as a second, and never mutate either; it returns a fresh value.`,
    ),
  ].join('\n');

const QUESTIONS = ['say ok', 'say yes', 'say no', 'say maybe', 'say hi', 'say bye'];

const main = async () => {
  // (a) relace, pinned, on each tier model it leads
  const relace = [];
  for (const model of [
    'moonshotai/kimi-k3',
    'z-ai/glm-5.3',
    'z-ai/glm-5.3-flash',
  ]) {
    const prefix = asPrefix(`${Date.now()}-relace-${model}`);
    const asks = [];
    for (const question of QUESTIONS.slice(0, 3))
      asks.push(
        await ask({
          model,
          prefix,
          question,
          provider: { only: ['relace'], allow_fallbacks: false },
        }),
      );
    relace.push({ model, asks });
  }

  // (b) flash, the default-qualified set past relace, with and without session_id
  const admitted = ['inference-net/fp8', 'ionstream', 'digitalocean', 'novita/fp8'];
  const sessions = [];
  for (const withSession of [true, false]) {
    const salt = `${Date.now()}-${withSession ? 'sid' : 'nosid'}`;
    const asks = [];
    for (const question of QUESTIONS)
      asks.push(
        await ask({
          model: 'deepseek/deepseek-v4.1-flash',
          prefix: asPrefix(salt),
          question,
          sessionId: withSession ? `probe-${salt}` : null,
          provider: { only: admitted, allow_fallbacks: false },
        }),
      );
    sessions.push({ withSession, admitted, asks });
  }

  process.stdout.write(
    JSON.stringify(
      { at: new Date().toISOString(), relace, sessions },
      null,
      2,
    ),
  );
};

main().catch((error) => {
  process.stderr.write(String(error?.stack ?? error));
  process.exit(1);
});
