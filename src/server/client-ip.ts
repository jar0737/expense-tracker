/**
 * The last forwarded address is the one our own proxy added; earlier ones come from the client and
 * prove nothing. Null when there is none.
 */
export function clientIp(headers: Headers | undefined): string | null {
  return headers?.get("x-forwarded-for")?.split(",").at(-1)?.trim() || null;
}
