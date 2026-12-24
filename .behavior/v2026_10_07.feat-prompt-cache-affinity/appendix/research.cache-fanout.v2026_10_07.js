/**
 * .what = live probe 6: does a fan-out of partitions read a shared head's cache?
 * .why = the wisher's use case: "rapid warm then use" — many parallel asks share a
 *        prompt prefix and differ in the partition. two arms per host:
 *        - burst: N asks fired at once on a fresh head, no warm-up (the control)
 *        - warm-then-fan: one ask awaited, then N asks fired at once on its head
 *
 * usage: node research.cache-fanout.v2026_10_07.js > out.json   (~1-2 min)
 */
const { keyrack } = require('rhachet/keyrack');
keyrack.source({ env: 'test', owner: 'ehmpath', mode: 'lenient' });
const KEY = process.env.OPENROUTER_API_KEY;
if (!KEY) throw new Error('OPENROUTER_API_KEY absent; unlock keyrack');
const MODEL = 'deepseek/deepseek-v4.1-flash';
const HOSTS = ['relace', 'decart/fp4', 'inference-net/fp8', 'ionstream', 'digitalocean'];
const FAN = 8;

const asPrefix = (salt) =>
  [`run ${salt}. you are a careful reviewer of typescript code.`,
   ...Array.from({ length: 400 }, (_, i) => `rule ${i}: a procedure named rule${i} must declare its input as one object, its context as a second, and never mutate either; it returns a fresh value.`),
  ].join('\n');

const ask = async (input) => {
  const t = Date.now();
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
  const body = await res.json().catch(() => ({}));
  return { ms: Date.now() - t, status: res.status, provider: body.provider ?? null,
    prompt: body.usage?.prompt_tokens ?? null, cached: body.usage?.prompt_tokens_details?.cached_tokens ?? null,
    cost: body.usage?.cost ?? null };
};

const fan = (input) => Promise.all(Array.from({ length: FAN }, (_, i) =>
  ask({ ...input, question: `partition ${i}: say ok` })));

const main = async () => {
  const t0 = Date.now();
  const out = await Promise.all(HOSTS.map(async (tag) => {
    const burst = await fan({ tag, prefix: asPrefix(`${t0}-${tag}-burst`) });
    const warmPrefix = asPrefix(`${t0}-${tag}-warm`);
    const warm = await ask({ tag, prefix: warmPrefix, question: 'warm: say ok' });
    const fanned = await fan({ tag, prefix: warmPrefix });
    return { tag, burst, warm, fanned };
  }));
  process.stdout.write(JSON.stringify({ at: new Date(t0).toISOString(), model: MODEL, fan: FAN, hosts: out }, null, 2));
};
main().catch((e) => { process.stderr.write(String(e?.stack ?? e)); process.exit(1); });
