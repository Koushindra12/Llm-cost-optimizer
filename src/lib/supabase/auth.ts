import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ActorSession } from "./types.ts";

export const WORKSPACE_COOKIE_NAME = "llm_opt_ws";
const DEV_FALLBACK_SESSION_SECRET = "dev-only-ephemeral-secret-change-in-prod-32b";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getSessionSecret(
  env: Record<string, string | undefined> = process.env
): string | null {
  const configured = env.WORKSPACE_SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  if (env.NODE_ENV === "production") {
    return null;
  }
  return DEV_FALLBACK_SESSION_SECRET;
}

export function signWorkspaceId(
  workspaceId: string,
  env: Record<string, string | undefined> = process.env
): string {
  const secret = getSessionSecret(env);
  if (!secret) {
    throw new Error(
      "WORKSPACE_SESSION_SECRET must be configured in production."
    );
  }
  const sig = crypto
    .createHmac("sha256", secret)
    .update(workspaceId)
    .digest("hex");
  return `${workspaceId}.${sig}`;
}

export function verifyWorkspaceToken(
  token: string,
  env: Record<string, string | undefined> = process.env
): string | null {
  const secret = getSessionSecret(env);
  if (!secret) return null;

  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;

  const workspaceId = token.slice(0, dotIdx);
  const providedSig = token.slice(dotIdx + 1);
  if (!UUID_REGEX.test(workspaceId) || !providedSig) {
    return null;
  }

  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(workspaceId)
    .digest("hex");

  const bufA = Buffer.from(providedSig, "utf8");
  const bufB = Buffer.from(expectedSig, "utf8");
  if (bufA.length !== bufB.length) {
    return null;
  }

  return crypto.timingSafeEqual(bufA, bufB) ? workspaceId : null;
}

export function parseCookieValue(
  cookieHeader: string | null,
  name: string
): string | null {
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(";");
  for (const part of parts) {
    const eqIdx = part.indexOf("=");
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(eqIdx + 1).trim());
    }
  }
  return null;
}

/**
 * Resolves the caller's verified identity from either:
 * 1. `Authorization: Bearer <supabase-jwt>` (verified via Supabase Auth)
 * 2. Signed `HttpOnly` workspace cookie `llm_opt_ws`
 *
 * Returns null if unauthenticated or credentials are invalid/forged.
 */
export async function resolveActorSession(
  request: Request,
  options?: {
    authClient?: SupabaseClient | null;
    env?: Record<string, string | undefined>;
  }
): Promise<ActorSession | null> {
  const authHeader = request.headers.get("authorization");
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (!token || !options?.authClient) {
      return null;
    }
    try {
      const { data, error } = await options.authClient.auth.getUser(token);
      if (error || !data.user) {
        return null;
      }
      return {
        ownerId: data.user.id,
        userId: data.user.id,
        authMode: "supabase-jwt",
      };
    } catch {
      return null;
    }
  }

  const cookieToken = parseCookieValue(
    request.headers.get("cookie"),
    WORKSPACE_COOKIE_NAME
  );
  if (!cookieToken) {
    return null;
  }

  const verifiedWorkspaceId = verifyWorkspaceToken(cookieToken, options?.env);
  if (!verifiedWorkspaceId) {
    return null;
  }

  return {
    ownerId: `ws:${verifiedWorkspaceId}`,
    userId: null,
    authMode: "workspace-cookie",
  };
}
