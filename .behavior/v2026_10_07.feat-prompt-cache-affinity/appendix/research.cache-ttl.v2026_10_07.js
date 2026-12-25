/**
 * .what = live probe 5: how long does a host hold a head in cache?
 * .why = groundwork for 1.vision F3: every hit so far came seconds apart; a lane
 *        re-run lands minutes later. if hosts evict fast, a 30-min record is moot
 *
 * .how = per host, warm three distinct heads at t0; re-ask head A at +5 min,
 *        head B at +12 min, head C at +25 min. each head is asked once after its
 *        warm-up, so no re-ask refreshes another's ttl
 *
 * usage: node research.cache-ttl.v2026_10_07.js > out.json   (~26 min)
 */
const { keyrack } = require('rhachet/keyrack');
keyrack.source({ env: 'test', owner: 'ehmpath', mode: 'lenient' });
const KEY = process.env.OPENROUTER_API_KEY;
if (!KEY) throw new Error('OPENROUTER_API_KEY absent; unlock keyrack');
const MODEL = 'deepseek/deepseek-v4.1-flash';
const HOSTS = ['inference-net/fp8', 'ionstream', 'digitalocean'];
const WAITS_MIN = [5, 12, 25];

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
  return { at: new Date().toISOString(), status: res.status, provider: body.provider ?? null,
    prompt: body.usage?.prompt_tokens ?? null, cached: body.usage?.prompt_tokens_details?.cached_tokens ?? null,
    cost: body.usage?.cost ?? null };
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const main = async () => {
  const t0 = Date.now();
  // warm every (host, wait) head at t0
  const heads = HOSTS.flatMap((tag) =>
    WAITS_MIN.map((waitMin) => ({ tag, waitMin, prefix: asPrefix(`${t0}-${tag}-${waitMin}`) })));
  for (const head of heads) head.warm = await ask({ ...head, question: 'say ok' });

  // re-ask each head once, at its wait
  for (const waitMin of WAITS_MIN) {
    const dueAt = t0 + waitMin * 60_000;
    await sleep(Math.max(0, dueAt - Date.now()));
    for (const head of heads.filter((h) => h.waitMin === waitMin))
      head.after = await ask({ ...head, question: 'say yes' });
  }

  process.stdout.write(JSON.stringify({ at: new Date(t0).toISOString(), model: MODEL,
    heads: heads.map(({ prefix, ...rest }) => rest) }, null, 2));
};
main().catch((e) => { process.stderr.write(String(e?.stack ?? e)); process.exit(1); });
