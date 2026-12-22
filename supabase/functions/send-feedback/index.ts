// Emails feedback, and reports about exercises and flexibility tests, from the app to the developer.
// Deploy with `supabase functions deploy send-feedback` after setting email secrets:
//   Resend (recommended for production):
//     supabase secrets set RESEND_API_KEY=re_... FEEDBACK_TO=you@example.com
//     (optional: FEEDBACK_FROM="Plie feedback <noreply@hogos.dev>")
//   Gmail fallback:
//     supabase secrets set GMAIL_USER=you@gmail.com GMAIL_APP_PASSWORD=<16-character app password>
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase.
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';
import nodemailer from 'npm:nodemailer@6.10.1';

/** Matches `EXERCISE_REASONS` and `TEST_REASONS` in `src/lib/feedback.ts`. */
const REASONS: Record<string, string> = {
  pain: 'Caused pain',
  unclear: 'Instructions unclear',
  video: "Video doesn't match",
  too_hard: 'Too hard',
  too_easy: 'Too easy',
  measurement: 'Measurement seems wrong',
  phone: "Phone measuring didn't work",
  position: "Can't get into position",
  other: 'Other',
};

const SUBJECT_LABELS = { exercise: 'Exercise', test: 'Test' } as const;
const MAX_MESSAGE = 2000;
const MAX_FIELD = 100;
const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const DEFAULT_RESEND_FROM = 'Plie feedback <noreply@hogos.dev>';

function respond(body: unknown, status: number) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/** A short single-line value from the request, so nothing typed can break the subject line. */
function field(value: unknown) {
  return typeof value === 'string' ? value.replace(/[\r\n]+/g, ' ').trim().slice(0, MAX_FIELD) : '';
}

/**
 * Checks and records a submission in `feedback_rate_limits` (at most `RATE_LIMIT_MAX` per rolling
 * hour per user). Fails open if the table hasn't been created yet so existing deploys keep working.
 */
async function checkRateLimit(url: string, userId: string): Promise<boolean> {
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!serviceKey) return true;

  const admin = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const cutoff = new Date(Date.now() - RATE_LIMIT_WINDOW_MS).toISOString();

  const { count, error: countError } = await admin
    .from('feedback_rate_limits')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .gte('created_at', cutoff);

  if (countError) {
    console.warn('send-feedback: rate-limit check skipped', countError.message);
    return true;
  }
  if ((count ?? 0) >= RATE_LIMIT_MAX) return false;

  const { error: insertError } = await admin.from('feedback_rate_limits').insert({ user_id: userId });
  if (insertError) console.warn('send-feedback: rate-limit record failed', insertError.message);

  // Best-effort cleanup of expired rows for this user so the table stays tiny.
  await admin.from('feedback_rate_limits').delete().eq('user_id', userId).lt('created_at', cutoff);
  return true;
}

async function sendViaResend(opts: {
  apiKey: string;
  from: string;
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
}) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${opts.apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: opts.from,
      to: [opts.to],
      ...(opts.replyTo && { reply_to: opts.replyTo }),
      subject: opts.subject,
      text: opts.text,
    }),
  });
  if (!response.ok) {
    throw new Error(`Resend returned ${response.status}: ${await response.text()}`);
  }
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return respond({ error: 'Use POST' }, 405);
  const authorization = request.headers.get('Authorization');
  if (!authorization) return respond({ error: 'Sign in first' }, 401);

  const url = Deno.env.get('SUPABASE_URL')!;
  // Only signed-in users can send, so strangers with the app's publishable key can't fill the
  // inbox, and every email has an address to reply to.
  const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await caller.auth.getUser();
  if (error || !data.user) return respond({ error: 'Sign in first' }, 401);
  const user = data.user;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return respond({ error: 'Send JSON' }, 400);
  }
  const kind = body.kind === 'exercise' ? 'exercise' : body.kind === 'test' ? 'test' : 'general';
  const reason = typeof body.reason === 'string' && Object.hasOwn(REASONS, body.reason) ? body.reason : null;
  const message = typeof body.message === 'string' ? body.message.trim().slice(0, MAX_MESSAGE) : '';
  if (kind === 'general' && !message) return respond({ error: 'Write a message' }, 400);

  const details: string[] = [];
  let subject = '[Plie] Feedback';
  if (kind !== 'general') {
    const id = field(kind === 'exercise' ? body.exerciseId : body.testId);
    const name = field(kind === 'exercise' ? body.exerciseName : body.testName) || id;
    if (!id || !reason) return respond({ error: 'Pick a reason' }, 400);
    const side = kind === 'test' ? field(body.side) : '';
    const reading = kind === 'test' ? field(body.reading) : '';
    const label = SUBJECT_LABELS[kind];
    subject = `[Plie] ${label} report: ${name}${side ? ` (${side})` : ''} — ${REASONS[reason]}`;
    details.push(`${label}: ${name} (${id})`, `Reason: ${REASONS[reason]}`);
    if (side) details.push(`Side: ${side}`);
    if (reading) details.push(`Reading on screen: ${reading}`);
  }
  details.push(
    `From: ${user.email ?? 'no email'} (${user.id})`,
    `App: ${field(body.appVersion) || 'unknown'} (${field(body.variant) || 'unknown'}) on ${field(body.platform) || 'unknown'}`
  );

  const allowed = await checkRateLimit(url, user.id);
  if (!allowed) {
    return respond({ error: 'Too many submissions. Please try again later.' }, 429);
  }

  // Plain text only, so nothing the user typed is ever rendered as HTML.
  const text = `${message || '(no message)'}\n\n---\n${details.join('\n')}\n`;
  const resendKey = Deno.env.get('RESEND_API_KEY');
  const gmail = Deno.env.get('GMAIL_USER');
  const password = Deno.env.get('GMAIL_APP_PASSWORD');

  try {
    if (resendKey) {
      const to = Deno.env.get('FEEDBACK_TO') || gmail;
      if (!to) {
        console.error('send-feedback: FEEDBACK_TO (or GMAIL_USER) is not set');
        return respond({ error: "Feedback isn't set up yet" }, 500);
      }
      await sendViaResend({
        apiKey: resendKey,
        from: Deno.env.get('FEEDBACK_FROM') || DEFAULT_RESEND_FROM,
        to,
        replyTo: user.email ?? undefined,
        subject,
        text,
      });
    } else if (gmail && password) {
      const transport = nodemailer.createTransport({
        host: 'smtp.gmail.com',
        // Edge Functions can't connect out on ports 25 or 587, so this uses SMTP over TLS on 465.
        port: 465,
        secure: true,
        auth: { user: gmail, pass: password },
      });
      await transport.sendMail({
        from: `Plie feedback <${gmail}>`,
        to: gmail,
        // Replying in Gmail answers the user directly.
        replyTo: user.email ?? undefined,
        subject,
        text,
      });
    } else {
      console.error('send-feedback: neither RESEND_API_KEY nor GMAIL_USER/GMAIL_APP_PASSWORD is set');
      return respond({ error: "Feedback isn't set up yet" }, 500);
    }
  } catch (failure) {
    console.error('send-feedback failed', failure);
    return respond({ error: "Couldn't send. Try again." }, 500);
  }
  return respond({ sent: true }, 200);
});
