// ChatGPT connection for the Skill prompt builder.
// The OpenAI key and the password stay on the server (Vercel environment variables).
// Jobs run in OpenAI's background mode, so long research tasks don't hit Vercel's time limit:
// the page starts a job, then polls it every few seconds. Replies continue the same
// conversation with previous_response_id, so the two approval stops in the prompt work.
import { createHash, timingSafeEqual } from 'node:crypto';

const OPENAI = 'https://api.openai.com/v1/responses';
const MODEL = () => process.env.OPENAI_MODEL || 'gpt-5';
const MAX_PROMPT = 400_000;   // characters
const MAX_IMAGES = 12;

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
});
const sameSecret = (a, b) => {
  const h = (x) => createHash('sha256').update(String(x)).digest();
  return timingSafeEqual(h(a), h(b));
};

async function openai(path, init = {}) {
  const r = await fetch(OPENAI + path, {
    ...init,
    headers: { authorization: 'Bearer ' + process.env.OPENAI_API_KEY, 'content-type': 'application/json' },
  });
  const text = await r.text();
  let data = null;
  try { data = JSON.parse(text); } catch {}
  if (!r.ok) {
    const msg = data?.error?.message || `OpenAI returned ${r.status}`;
    const e = new Error(msg); e.status = r.status; throw e;
  }
  return data;
}

// Collect the answer text and count web searches from a Responses API object.
function summarise(resp) {
  let text = '', searches = 0;
  for (const item of resp.output || []) {
    if (item.type === 'web_search_call') searches++;
    if (item.type === 'message') for (const c of item.content || []) if (c.type === 'output_text') text += c.text;
  }
  return {
    id: resp.id,
    status: resp.status, // queued | in_progress | completed | failed | cancelled | incomplete
    text,
    searches,
    error: resp.error?.message || (resp.status === 'incomplete' ? 'Stopped early: ' + (resp.incomplete_details?.reason || 'unknown reason') : null),
    model: resp.model,
  };
}

export function GET() {
  return json({ configured: !!(process.env.OPENAI_API_KEY && process.env.APP_PASSWORD), model: MODEL() });
}

export async function POST(request) {
  if (!process.env.OPENAI_API_KEY || !process.env.APP_PASSWORD) {
    return json({ error: 'The server is missing OPENAI_API_KEY or APP_PASSWORD. Add them in Vercel > Settings > Environment Variables, then redeploy.' }, 503);
  }
  if (!sameSecret(request.headers.get('x-app-password') || '', process.env.APP_PASSWORD)) {
    return json({ error: 'Wrong password.' }, 401);
  }
  let body;
  try { body = await request.json(); } catch { return json({ error: 'Bad request.' }, 400); }

  try {
    if (body.action === 'start') {
      const prompt = String(body.prompt || '');
      if (!prompt.trim()) return json({ error: 'The prompt is empty.' }, 400);
      if (prompt.length > MAX_PROMPT) return json({ error: 'The prompt is too long.' }, 413);
      const images = (Array.isArray(body.images) ? body.images : [])
        .filter((u) => typeof u === 'string' && /^data:image\/(png|jpeg|webp|gif);base64,/.test(u))
        .slice(0, MAX_IMAGES);
      const payload = {
        model: MODEL(),
        input: [{ role: 'user', content: [
          { type: 'input_text', text: prompt },
          ...images.map((u) => ({ type: 'input_image', image_url: u })),
        ] }],
        background: true,
        store: true, // required by background mode; OpenAI keeps the job so it can be polled
      };
      if (body.webSearch) payload.tools = [{ type: 'web_search' }];
      // Follow-up message in the same conversation (e.g. "Phase 1 approved, start Phase 2").
      if (body.previousId) {
        if (!/^resp_[A-Za-z0-9_-]+$/.test(String(body.previousId))) return json({ error: 'Unknown conversation.' }, 400);
        payload.previous_response_id = String(body.previousId);
      }
      return json(summarise(await openai('', { method: 'POST', body: JSON.stringify(payload) })));
    }

    const id = String(body.id || '');
    if (!/^resp_[A-Za-z0-9_-]+$/.test(id)) return json({ error: 'Unknown job.' }, 400);
    if (body.action === 'poll') return json(summarise(await openai('/' + id)));
    if (body.action === 'cancel') return json(summarise(await openai('/' + id + '/cancel', { method: 'POST' })));
    return json({ error: 'Unknown action.' }, 400);
  } catch (e) {
    return json({ error: 'OpenAI: ' + e.message }, e.status === 404 ? 404 : 502);
  }
}
