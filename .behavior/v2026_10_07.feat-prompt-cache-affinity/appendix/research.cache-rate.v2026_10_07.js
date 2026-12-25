/**
 * .what = live probe 4: hit rate per host over 8 sequential same-prefix asks, pinned
 * .why = groundwork for 1.vision: the json-ask floor pick on flash (decart/fp4)
 *        cached late in probe 1; measure its rate beside a host that cached at once
 *
 * usage: node research.cache-rate.v2026_10_07.js > out.json
 */
const { keyrack } = require('rhachet/keyrack');
keyrack.source({ env: 'test', owner: 'ehmpath', mode: 'lenient' });
const KEY = process.env.OPENROUTER_API_KEY;
const MODEL = 'deepseek/deepseek-v4.1-flash';
const HOSTS = ['decart/fp4', 'inference-net/fp8', 'ionstream', 'digitalocean'];
const asPrefix = (salt) =>
  [`run ${salt}. you are a careful reviewer of typescript code.`,
   ...Array.from({ length: 400 }, (_, i) => `rule ${i}: a procedure named rule${i} must declare its input as one object, its context as a second, and never mutate either; it returns a fresh value.`),
  ].join('\n');
const ask = async (input) => {
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { authorization: `Bearer ${KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      messages: [{ role: 'system', content: input.prefix }, { role: 'user', content: input.question }],
      max_tokens: 16,
      provider: { only: [input.tag], allow_fallbacks: false },
    }),
  });
  const body = await res.json();
  return { status: res.status, provider: body.provider ?? null, prompt: body.usage?.prompt_tokens ?? null,
    cached: body.usage?.prompt_tokens_details?.cached_tokens ?? null, cost: body.usage?.cost ?? null };
};
const main = async () => {
  const hosts = [];
  for (const tag of HOSTS) {
    const prefix = asPrefix(`${Date.now()}-${tag}`);
    const asks = [];
    for (let i = 0; i < 8; i++) asks.push(await ask({ tag, prefix, question: `say ${i}` }));
    const warm = asks.slice(1).filter((a) => a.status === 200);
    hosts.push({ tag, asks,
      warmHits: warm.filter((a) => (a.cached ?? 0) > 0).length, warmAsks: warm.length });
  }
  process.stdout.write(JSON.stringify({ at: new Date().toISOString(), model: MODEL, hosts }, null, 2));
};
main().catch((e) => { process.stderr.write(String(e?.stack ?? e)); process.exit(1); });
