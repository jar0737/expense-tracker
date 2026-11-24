import { clientIp } from "./client-ip";
import { enforceRateLimit, rateLimitKey, type RateLimit } from "./services/rate-limit";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

/** Failed attempts on login, registration and reset, per path, address and e-mail. */
export const AUTH_LIMIT: RateLimit = { limit: 5, windowMs: 15 * MINUTE };

/** All of those attempts of one address, over any number of accounts. */
export const AUTH_IP_LIMIT: RateLimit = { limit: 50, windowMs: 15 * MINUTE };

/** Expensive or sensitive actions, per user. */
export const LIMITS = {
  upload: { limit: 60, windowMs: HOUR },
  bulk: { limit: 30, windowMs: HOUR },
  export: { limit: 10, windowMs: HOUR },
  "data-export": { limit: 5, windowMs: HOUR },
  "delete-account": { limit: 5, windowMs: 15 * MINUTE },
} satisfies Record<string, RateLimit>;

/** All of those actions together, per address. */
export const IP_LIMIT: RateLimit = { limit: 300, windowMs: HOUR };

/** Answers 429 once the user or their address has used an action too often. */
export async function limitAction(request: Request, action: keyof typeof LIMITS, userId: string) {
  await enforceRateLimit(rateLimitKey(action, userId), LIMITS[action]);
  const ip = clientIp(request.headers);
  // Without an address everyone would share one counter, and one user could lock out all others.
  if (ip) await enforceRateLimit(rateLimitKey("ip", ip), IP_LIMIT);
}
