const H = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization,X-Admin-Secret",
};

const j = (d, s = 200) =>
  new Response(JSON.stringify(d), {
    status: s,
    headers: { "Content-Type": "application/json", ...H },
  });

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: H });

    if (u.pathname === "/api/health") {
      return j({
        ok: true,
        hasSupabaseUrl: Boolean(env?.SUPABASE_URL),
        hasServiceRoleKey: Boolean(env?.SUPABASE_SERVICE_ROLE_KEY),
        hasAdminSecret: Boolean(env?.ADMIN_SECRET),
      });
    }

    if (u.pathname.startsWith("/api/")) {
      if (!env?.SUPABASE_URL || !env?.SUPABASE_SERVICE_ROLE_KEY) {
        return j({ ok: false, error: "server misconfigured" }, 500);
      }
    }

    const sb = {
      apikey: env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      "Content-Type": "application/json",
    };

    if (u.pathname === "/api/add-money" && req.method === "POST") {
      let b;
      try {
        b = await req.json();
      } catch {
        return j({ ok: false, error: "invalid json" }, 400);
      }
      const amount = Number(b?.amount);
      if (!b?.user_id || !Number.isFinite(amount) || amount <= 0 || !b?.trx_id) {
        return j({ ok: false, error: "invalid input" }, 400);
      }
      const r = await fetch(`${env.SUPABASE_URL}/rest/v1/deposit_requests`, {
        method: "POST",
        headers: { ...sb, Prefer: "return=representation" },
        body: JSON.stringify({
          user_id: String(b.user_id),
          amount,
          method: String(b.method || "manual"),
          sender_number: String(b.sender_number || ""),
          trx_id: String(b.trx_id),
          status: "pending",
        }),
      });
      return new Response(await r.text(), {
        status: r.status,
        headers: { "Content-Type": "application/json", ...H },
      });
    }

    if (u.pathname === "/api/add-money/approve" && req.method === "POST") {
      const secret = req.headers.get("X-Admin-Secret") || "";
      if (!env?.ADMIN_SECRET || secret !== env.ADMIN_SECRET) {
        return j({ ok: false, error: "unauthorized" }, 401);
      }

      let b;
      try {
        b = await req.json();
      } catch {
        return j({ ok: false, error: "invalid json" }, 400);
      }
      const amount = Number(b?.amount);
      if (!b?.deposit_id || !b?.user_id || !Number.isFinite(amount) || amount <= 0) {
        return j({ ok: false, error: "invalid input" }, 400);
      }

      const rpc = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/credit_verified_deposit`, {
        method: "POST",
        headers: sb,
        body: JSON.stringify({ p_user_id: String(b.user_id), p_amount: amount }),
      });
      if (!rpc.ok) return j({ ok: false, step: "rpc", error: await rpc.text() }, rpc.status);

      const upd = await fetch(
        `${env.SUPABASE_URL}/rest/v1/deposit_requests?id=eq.${encodeURIComponent(String(b.deposit_id))}`,
        {
          method: "PATCH",
          headers: { ...sb, Prefer: "return=representation" },
          body: JSON.stringify({ status: "approved" }),
        }
      );
      return new Response(await upd.text(), {
        status: upd.status,
        headers: { "Content-Type": "application/json", ...H },
      });
    }

    return env?.ASSETS?.fetch
      ? env.ASSETS.fetch(req)
      : new Response("Worker is running", { status: 200, headers: H });
  },
};
