// Household invites, run on Supabase (Edge Function "manage-users").
// Only the household owner (a signed-in user who is not someone else's member) can call it.
// The service-role key and database URL come from the function's built-in environment; they never reach the browser.
// Actions:
//   invite {email}     allow-list the email, create the account, email an invite (or return a one-time link
//                      when the email can't be sent), and add them to the owner's household
//   link   {member_id} a fresh one-time sign-in link for a member who still needs to set a password
//   remove {member_id} take them out of the household and the allow list, and delete their login
import { createClient } from "npm:@supabase/supabase-js@2";
import postgres from "npm:postgres@3";

const SITE = "https://budgettracker-kohl.vercel.app";
const PREVIEW = /^https:\/\/budgettracker-[a-z0-9-]+-mc-loud-construction\.vercel\.app$/;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { max: 1, prepare: false });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: { user } } = await admin.auth.getUser(token);
  if (!user) return json({ error: "Please sign in again." }, 401);
  const [mem] = await sql`select owner_id from public.household_members where member_id = ${user.id}`;
  if (mem) return json({ error: "Only the account owner can add or remove people." }, 403);

  let body: { action?: string; email?: string; member_id?: string; origin?: string } = {};
  try { body = await req.json(); } catch { return json({ error: "Bad request." }, 400); }
  // where the link in the email sends people back to: the live site, or a preview of it
  const origin = body.origin && PREVIEW.test(body.origin) ? body.origin : SITE;
  const redirectTo = origin + "/?welcome=1";

  async function oneTimeLink(email: string) {
    for (const type of ["invite", "magiclink"] as const) {
      const { data, error } = await admin.auth.admin.generateLink({ type, email, options: { redirectTo } });
      if (!error && data?.properties?.action_link) return { link: data.properties.action_link, id: data.user?.id };
    }
    return null;
  }

  if (body.action === "invite") {
    const email = String(body.email || "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) return json({ error: "That email address does not look right." }, 400);
    if (email === (user.email || "").toLowerCase()) return json({ error: "That is your own email." }, 400);
    const [existing] = await sql`select u.id, m.owner_id from auth.users u left join public.household_members m on m.member_id = u.id where lower(u.email) = ${email}`;
    if (existing && existing.owner_id !== user.id) return json({ error: "That email already has its own account here." }, 409);
    if (existing) return json({ error: "They are already in your household. Use “New link” if they need to set a password." }, 409);
    await sql`insert into private.allowed_emails (email) select ${email} where not exists (select 1 from private.allowed_emails where lower(email) = ${email})`;
    let id: string | undefined, emailed = false, link: string | undefined, emailError: string | undefined;
    const inv = await admin.auth.admin.inviteUserByEmail(email, { redirectTo });
    if (!inv.error && inv.data?.user) { id = inv.data.user.id; emailed = true; }
    else {
      emailError = inv.error?.message;
      const l = await oneTimeLink(email);
      if (!l) { await sql`delete from private.allowed_emails where lower(email) = ${email}`; return json({ error: "Could not create the account: " + (emailError || "unknown error") }, 500); }
      id = l.id; link = l.link;
      if (!id) { const [u] = await sql`select id from auth.users where lower(email) = ${email}`; id = u?.id; }
    }
    await sql`insert into public.household_members (member_id, owner_id, email, owner_email) values (${id!}, ${user.id}, ${email}, ${user.email || null}) on conflict (member_id) do nothing`;
    return json({ ok: true, emailed, link, emailError });
  }

  if (body.action === "link" || body.action === "remove") {
    const [m] = await sql`select member_id, email from public.household_members where member_id = ${String(body.member_id || "")} and owner_id = ${user.id}`;
    if (!m) return json({ error: "That person is not in your household." }, 404);
    if (body.action === "link") {
      const l = await oneTimeLink(m.email);
      return l ? json({ ok: true, link: l.link }) : json({ error: "Could not make a link." }, 500);
    }
    await sql`delete from public.household_members where member_id = ${m.member_id}`;
    await sql`delete from private.allowed_emails where lower(email) = ${m.email.toLowerCase()}`;
    const { error } = await admin.auth.admin.deleteUser(m.member_id);
    return error ? json({ error: "Removed from your household, but deleting the login failed: " + error.message }, 500) : json({ ok: true });
  }
  return json({ error: "Unknown action." }, 400);
});
