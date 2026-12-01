// PSA 10 Values friend relay: prices up to 5 cards with Brian's Claude key, for people who have his friend code.
// Brian's key never leaves Supabase. Spending stops at CAP_USD a month (default $10).
// Secrets (Supabase > Edge Functions > Secrets): ANTHROPIC_API_KEY, FRIEND_CODES (comma list), CAP_USD (optional).
// Deploy with "Verify JWT" OFF (friends have no Supabase login). Needs supabase/psa10-relay.sql run once.
import Anthropic from 'npm:@anthropic-ai/sdk@1.6.0';
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';

const ORIGINS = ['https://brianbadical.github.io', 'http://localhost:8765'];
const MODEL = 'claude-sonnet-5-5', IN_USD = 2, OUT_USD = 10, SEARCH_USD = 0.01;
const SITES = ['pricecharting.com', 'ebay.com', 'psacard.com', 'getcollectr.com'];
const SYSTEM = 'You look up graded Pokémon and other trading card prices for a US card seller. Prices you report come from the pages you looked at, never from memory. Japanese and English cards are priced separately.';

// Same ask as psa10/logic.js prompt(); keep the two in step.
function cardLine(c: Card, i: number) {
  return (i + 1) + '. ' + [c.name, c.set ? 'set: ' + c.set : '', c.number ? '#' + c.number : '', c.variant ? 'version: ' + c.variant : '',
    c.jp ? 'JAPANESE card' : 'English card'].filter(Boolean).join(' | ');
}
function prompt(batch: Card[]) {
  return 'Find what a PSA 10 copy of each card below sells for in the US right now.\n\n' + batch.map(cardLine).join('\n') + '\n\n' +
    'Where to look, best first:\n' +
    '1. PriceCharting: the exact card\'s page, its "PSA 10" price. Also note its "Ungraded" price.\n' +
    '2. eBay sold listings of PSA 10 copies from the last 90 days: average the recent sales and count them.\n' +
    '3. PSA auction prices (psacard.com/auctionprices) or Collectr when the others have little or nothing.\n' +
    'Rules:\n' +
    '- Match the exact version: set, number, holo or reverse holo, 1st edition, promo stamps, language.\n' +
    '- A JAPANESE card gets the Japanese PSA 10 price only, never the English version\'s price. The same goes the other way.\n' +
    '- Never guess a price from memory. If you find no PSA 10 sales, use null.\n' +
    '- comps = how many real sales the price rests on (eBay or PSA sales you counted; PriceCharting\'s sales count if it shows one). Use null if unknown.\n' +
    '- sure=false when you are not certain you found the right card or version.\n' +
    '- Keep notes to a few plain words.\n' +
    'End your reply with one ```json code block, exactly this shape, one entry per card, i = the card\'s number above:\n' +
    '{"cards":[{"i":1,"psa10":0,"raw":null,"source":"PriceCharting","comps":0,"url":"","sure":true,"note":""}]}';
}

type Card = { name: string; set: string; number: string; variant: string; jp: boolean };
const clip = (v: unknown, n: number) => String(v ?? '').replace(/[\r\n]+/g, ' ').slice(0, n);

Deno.serve(async (req) => {
  const origin = req.headers.get('origin') || '';
  const cors = {
    'Access-Control-Allow-Origin': ORIGINS.includes(origin) ? origin : ORIGINS[0],
    'Access-Control-Allow-Headers': 'content-type, authorization, apikey, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };
  const out = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'content-type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return out(405, { error: 'POST only' });

  let body: { code?: string; cards?: unknown[] };
  try { body = await req.json(); } catch { return out(400, { error: 'Bad request' }); }
  const codes = (Deno.env.get('FRIEND_CODES') || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  const code = String(body.code || '').trim().toLowerCase();
  if (!code || !codes.includes(code)) return out(403, { error: 'That friend code is not on the list.' });
  const cards: Card[] = (Array.isArray(body.cards) ? body.cards : []).slice(0, 5).map((c: any) => ({
    name: clip(c?.name, 120), set: clip(c?.set, 80), number: clip(c?.number, 30), variant: clip(c?.variant, 40), jp: !!c?.jp,
  })).filter((c) => c.name);
  if (!cards.length) return out(400, { error: 'No cards sent.' });

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const month = new Date().toISOString().slice(0, 7);
  const cap = Number(Deno.env.get('CAP_USD') || 10);
  const { data: row } = await db.from('psa10_usage').select('usd').eq('month', month).maybeSingle();
  const spent = Number(row?.usd || 0);
  if (spent >= cap) return out(402, { error: 'This month\'s free pricing is used up. It starts again on the 1st.', spent, cap });

  const client = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY')! });
  let messages: any[] = [{ role: 'user', content: prompt(cards) }], msg: any;
  const use = { inTok: 0, outTok: 0, searches: 0 };
  try {
    for (let i = 0; i < 5; i++) {
      msg = await client.beta.messages.stream({
        model: MODEL, max_tokens: 16000,
        betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
        output_config: { effort: 'low' },
        system: SYSTEM,
        tools: [
          { type: 'web_search_20260209', name: 'web_search', max_uses: 3 * cards.length, allowed_domains: SITES },
          { type: 'web_fetch_20260209', name: 'web_fetch', max_uses: 2 * cards.length, allowed_domains: SITES },
        ],
        messages,
      } as any).finalMessage();
      const u = msg.usage || {};
      use.inTok += (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
      use.outTok += u.output_tokens || 0;
      use.searches += u.server_tool_use?.web_search_requests || 0;
      if (msg.stop_reason !== 'pause_turn') break;
      messages = messages.concat([{ role: 'assistant', content: msg.content }]);
    }
  } catch (e: any) {
    return out(e?.status === 429 || e?.status === 529 ? 503 : 502, { error: 'The price checker is busy. Try again in a minute.' });
  } finally {
    const cost = use.inTok / 1e6 * IN_USD + use.outTok / 1e6 * OUT_USD + use.searches * SEARCH_USD;
    if (cost > 0) await db.rpc('psa10_add_usage', { m: month, amt: cost });
  }
  const text = (msg?.content || []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('\n');
  return out(200, { text, spent: spent + use.inTok / 1e6 * IN_USD + use.outTok / 1e6 * OUT_USD + use.searches * SEARCH_USD, cap });
});
