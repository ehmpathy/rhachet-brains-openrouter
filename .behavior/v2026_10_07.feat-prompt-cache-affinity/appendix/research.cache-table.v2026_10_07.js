/**
 * .what = live probe 2: per tier model, each endpoint's cache flag, cache-read
 *         rate, zdr membership, and speed; then session_id stickiness over an
 *         admitted set of several hosts
 * .why = groundwork for 1.vision: does the default filter set hold any host
 *        that caches, and does openrouter keep a session on one host when we
 *        admit several (only: [...]) rather than one?
 *
 * usage: node research.cache-table.v2026_10_07.js > out.json
 */
const { keyrack } = require('rhachet/keyrack');

keyrack.source({ env: 'test', owner: 'ehmpath', mode: 'lenient' });
const KEY = process.env.OPENROUTER_API_KEY;
if (!KEY) throw new Error('OPENROUTER_API_KEY absent; unlock keyrack');
const BASE = 'https://openrouter.ai/api/v1';

const MODELS = [
  'deepseek/deepseek-v4.1-flash',
  'deepseek/deepseek-v4-pro',
  'moonshotai/kimi-k3',
  'z-ai/glm-5.3',
  'z-ai/glm-5.3-flash',
];

const get = async (path) =>
  (
    await fetch(`${BASE}${path}`, {
      headers: { authorization: `Bearer ${KEY}` },
    })
  ).json();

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

const main = async () => {
  const zdrBody = await get('/endpoints/zdr');
  const zdrRows = zdrBody.data ?? [];

  const tables = [];
  for (const model of MODELS) {
    const body = await get(`/models/${model}/endpoints`);
    const zdrTags = zdrRows
      .filter((row) => row.model_id === model || row.model === model)
      .map((row) => row.tag ?? row.provider_name);
    const rows = (body.data?.endpoints ?? [])
      .map((e) => ({
        tag: e.tag,
        implicitCache: e.supports_implicit_caching ?? null,
        promptPerM: Number(e.pricing.prompt) * 1e6,
        cacheReadPerM:
          e.pricing.input_cache_read === undefined
            ? null
            : Number(e.pricing.input_cache_read) * 1e6,
        discount: e.pricing.discount ?? 0,
        tpsP50: e.throughput_last_30m?.p50 ?? null,
        zdr: zdrTags.includes(e.tag),
        status: e.status ?? null,
      }))
      .sort((a, b) => a.promptPerM - b.promptPerM);
    tables.push({ model, rows });
  }

  // the default filters, as the floor applies them: zdr, p50 >= 50 tok/s
  const flash = tables[0];
  const defaults = flash.rows.filter((r) => r.zdr && (r.tpsP50 ?? 0) >= 50);

  // session_id stickiness over an admitted set of the 4 cheapest cache hosts
  const cacheHosts = defaults
    .filter((r) => r.implicitCache !== false && r.cacheReadPerM !== null)
    .slice(0, 4)
    .map((r) => r.tag);
  const sessions = [];
  for (const withSession of [true, false]) {
    const salt = `${Date.now()}-${withSession ? 'sid' : 'nosid'}`;
    const asks = [];
    for (const question of ['say ok', 'say yes', 'say no', 'say maybe', 'say hi']) {
      asks.push(
        await ask({
          model: flash.model,
          prefix: asPrefix(salt),
          question,
          sessionId: withSession ? `probe-${salt}` : null,
          provider: { only: cacheHosts, allow_fallbacks: false },
        }),
      );
    }
    sessions.push({ withSession, admitted: cacheHosts, asks });
  }

  process.stdout.write(
    JSON.stringify(
      {
        at: new Date().toISOString(),
        zdrSample: zdrRows.slice(0, 2),
        tables,
        defaultsFlash: defaults,
        sessions,
      },
      null,
      2,
    ),
  );
};

main().catch((error) => {
  process.stderr.write(String(error?.stack ?? error));
  process.exit(1);
});
