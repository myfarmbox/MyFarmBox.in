import { createRemoteJWKSet, jwtVerify } from "jose";
const googleKeys = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs"),
);
export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    const allowed = (env.ALLOWED_ORIGINS || "")
      .split(",")
      .map((value) => value.trim());
    const headers = {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      Vary: "Origin",
    };
    if (!origin || !allowed.includes(origin))
      return new Response(
        JSON.stringify({ ok: false, error: "Origin not configured" }),
        { status: 403, headers },
      );
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Headers"] = "Authorization, Content-Type";
    headers["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    if (request.method === "OPTIONS")
      return new Response(null, { status: 204, headers });
    if (request.method !== "POST")
      return new Response("{}", { status: 405, headers });
    try {
      if (!env.APPS_SCRIPT_URL || !env.PROXY_SECRET || !env.GOOGLE_CLIENT_ID)
        throw new Error("Backend configuration incomplete");
      const raw = await request.text();
      if (raw.length > 24000) throw new Error("Request too large");
      const body = JSON.parse(raw);
      let email = "";
      if (body.action !== "catalog") {
        const token = request.headers
          .get("Authorization")
          ?.replace(/^Bearer /, "");
        const { payload } = await jwtVerify(token || "", googleKeys, {
          issuer: ["https://accounts.google.com", "accounts.google.com"],
          audience: env.GOOGLE_CLIENT_ID,
        });
        if (
          payload.email_verified !== true ||
          !payload.email ||
          !(String(payload.email).endsWith("@gmail.com") || payload.hd)
        )
          throw new Error("Use a verified Gmail or Google Workspace account");
        email = String(payload.email).toLowerCase();
      }
      const response = await fetch(env.APPS_SCRIPT_URL, {
        method: "POST",
        redirect: "follow",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: body.action,
          data: body.data || {},
          email,
          secret: env.PROXY_SECRET,
        }),
      });
      if (!response.ok) throw new Error("Google Sheets service unavailable");
      const result = await response.json();
      return new Response(JSON.stringify(result), { headers });
    } catch {
      return new Response(
        JSON.stringify({
          ok: false,
          error:
            "Request failed. Check sign-in, backend settings and service availability.",
        }),
        { status: 400, headers },
      );
    }
  },
};
