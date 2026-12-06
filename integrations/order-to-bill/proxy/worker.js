import { createRemoteJWKSet, importX509, jwtVerify } from "jose";
const googleKeys = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs"),
);
const firebaseCertificateUrl =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
const memberActions = new Set([
  "memberAccess", "checkout", "registerMember", "saveMemberDetails",
  "memberWhatsAppConsent", "createProfileTopup", "notifyProfileTopup", "profileTopupStatus",
  "me", "memberProfile", "saveDeliveryAddress", "requestMembership",
]);
let certificates;
let certificatesExpireAt = 0;

async function firebaseKey(header) {
  if (!header.kid || header.alg !== "RS256") throw new Error("Invalid Firebase signature header");
  if (!certificates || Date.now() >= certificatesExpireAt) {
    const response = await fetch(firebaseCertificateUrl);
    if (!response.ok) throw new Error("Firebase signing keys unavailable");
    certificates = await response.json();
    const maxAge = /max-age=(\d+)/i.exec(response.headers.get("Cache-Control") || "");
    certificatesExpireAt = Date.now() + Number(maxAge?.[1] || 0) * 1000;
  }
  if (!Object.hasOwn(certificates, header.kid)) throw new Error("Unknown Firebase signing key");
  return importX509(certificates[header.kid], "RS256");
}

async function verifiedMember(token, projectId, phoneOnly) {
  if (!projectId) throw new Error("Member sign-in is unavailable");
  const { payload } = await jwtVerify(token, firebaseKey, {
    algorithms: ["RS256"],
    issuer: "https://securetoken.google.com/" + projectId,
    audience: projectId,
    requiredClaims: ["sub", "iat", "exp", "auth_time"],
    maxTokenAge: "1h",
    clockTolerance: 5,
  });
  if (typeof payload.sub !== "string" || !payload.sub ||
      typeof payload.auth_time !== "number" || payload.auth_time > Date.now() / 1000 + 5)
    throw new Error("Invalid member identity");
  const provider = payload.firebase?.sign_in_provider;
  if (provider === "phone" && /^\+[1-9]\d{9,14}$/.test(payload.phone_number || ""))
    return "phone:" + payload.phone_number;
  if (!phoneOnly && ["google.com", "password"].includes(provider) &&
      payload.email_verified === true && typeof payload.email === "string" &&
      /^[^\s@]+@[^\s@]+$/.test(payload.email))
    return payload.email.toLowerCase();
  throw new Error("Verified member identity required");
}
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
      let identity = "";
      if (body.action !== "catalog") {
        const token = request.headers
          .get("Authorization")
          ?.replace(/^Bearer /, "");
        if (["phone", "firebase-member"].includes(body.signInMethod)) {
          if (!memberActions.has(body.action)) throw new Error("Member sign-in is required for a member action");
          identity = await verifiedMember(token || "", env.FIREBASE_PROJECT_ID, body.signInMethod === "phone");
        } else {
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
          identity = String(payload.email).toLowerCase();
        }
      }
      const response = await fetch(env.APPS_SCRIPT_URL, {
        method: "POST",
        redirect: "follow",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: body.action,
          data: body.data || {},
          email: identity,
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
