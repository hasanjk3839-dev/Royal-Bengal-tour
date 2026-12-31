export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/health") {
      return Response.json({
        ok: true,
        hasSupabaseUrl: Boolean(env?.SUPABASE_URL),
        hasServiceRoleKey: Boolean(env?.SUPABASE_SERVICE_ROLE_KEY),
      });
    }

    if (env?.ASSETS && typeof env.ASSETS.fetch === "function") {
      return env.ASSETS.fetch(request);
    }

    return new Response("Worker is running (ASSETS binding missing).", {
      status: 200,
    });
  },
};
