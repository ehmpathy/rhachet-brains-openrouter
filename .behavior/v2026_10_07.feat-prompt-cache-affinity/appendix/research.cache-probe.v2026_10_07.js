/**
 * .what = live probe: does a shared prompt prefix read the cache, per host?
 * .why = groundwork for 1.vision; the wish claims ~0% cache hits on the flash tier
 *
 * .how = for the N cheapest speed-qualified endpoints of one model, send the same
 *        long-prefix ask 3x in a row, pinned to that one endpoint (only: [tag],
 *        no fallback), and record the cached tokens each reply reports.
 *        then send 3x unpinned (openrouter's own balancer) to see its stickiness.
 *
 * usage: node research.cache-probe.v2026_10_07.js <model> <hosts> > out.json
 */
const { keyrack } = require('rhachet/keyrack');

keyrack.source({ env: 'test', owner: 'ehmpath', mode: 'lenient' });
const KEY = process.env.OPENROUTER_API_KEY;
if (!KEY) throw new Error('OPENROUTER_API_KEY absent; unlock keyrack');

const MODEL = process.argv[2] ?? 'deepseek/deepseek-v4.1-flash';
const HOSTS = Number(process.argv[3] ?? 5);
const BASE = 'https://openrouter.ai/api/v1';

const get = async (path) => {
  const res = await fetch(`${BASE}${path}`, {
    headers: { authorization: `Bearer ${KEY}` },
  });
  return res.json();
};

const ask = async (input) => {
  const startedAt = Date.now();
  const res = await fetch(`${BASE}/chat/completions`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${KEY}`,
      'content-type': 'application/json',
      ...(input.headers ?? {}),
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        { role: 'system', content: input.prefix },
        { role: 'user', content: input.question },
      ],
      max_tokens: 16,
      usage: { include: true },
      ...(input.provider ? { provider: input.provider } : {}),
      ...(input.extra ?? {}),
    }),
  });
  const body = await res.json();
  return {
    status: res.status,
    ms: Date.now() - startedAt,
    provider: body.provider ?? null,
    error: body.error?.message ?? null,
    usage: body.usage ?? null,
  };
};

// a ~6k token prefix, unique per run so the first ask is cold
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
  // read the endpoints, whole, so every pricing field is on record
  const endpointsBody = await get(`/models/${MODEL}/endpoints`);
  const endpoints = endpointsBody.data.endpoints;
  const pricingKeys = [
    ...new Set(endpoints.flatMap((e) => Object.keys(e.pricing ?? {}))),
  ];
  const endpointKeys = [...new Set(endpoints.flatMap((e) => Object.keys(e)))];

  // the cheapest speed-qualified hosts, as the floor would rank them
  const ranked = endpoints
    .filter((e) => (e.throughput_last_30m?.p50 ?? 0) >= 50)
    .sort((a, b) => Number(a.pricing.prompt) - Number(b.pricing.prompt))
    .slice(0, HOSTS);

  const pinned = [];
  for (const endpoint of ranked) {
    const prefix = asPrefix(`${Date.now()}-${endpoint.tag}`);
    const asks = [];
    for (const question of ['say ok', 'say yes', 'say no']) {
      asks.push(
        await ask({
          prefix,
          question,
          provider: { only: [endpoint.tag], allow_fallbacks: false },
        }),
      );
    }
    pinned.push({
      tag: endpoint.tag,
      pricing: endpoint.pricing,
      asks: asks.map((a) => ({
        status: a.status,
        ms: a.ms,
        provider: a.provider,
        error: a.error,
        prompt: a.usage?.prompt_tokens ?? null,
        cached: a.usage?.prompt_tokens_details?.cached_tokens ?? null,
        cacheWrite: a.usage?.prompt_tokens_details?.cache_write_tokens ?? null,
        cost: a.usage?.cost ?? null,
        usageRaw: a.usage,
      })),
    });
  }

  // unpinned: openrouter's own balancer, same prefix thrice
  const prefixFree = asPrefix(`${Date.now()}-free`);
  const unpinned = [];
  for (const question of ['say ok', 'say yes', 'say no', 'say maybe']) {
    const a = await ask({ prefix: prefixFree, question });
    unpinned.push({
      status: a.status,
      provider: a.provider,
      prompt: a.usage?.prompt_tokens ?? null,
      cached: a.usage?.prompt_tokens_details?.cached_tokens ?? null,
      cost: a.usage?.cost ?? null,
    });
  }

  process.stdout.write(
    JSON.stringify(
      {
        at: new Date().toISOString(),
        model: MODEL,
        endpointKeys,
        pricingKeys,
        pinned,
        unpinned,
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
