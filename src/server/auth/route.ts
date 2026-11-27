import { toResponse } from "@/server/error-response";
import { withRequestLog } from "@/server/request-log";
import { assertOwnOrigin } from "./origin";
import { requireUser, type SessionUser } from "./require-user";

type RouteContext<P> = { params: Promise<P> };

type AuthedHandler<P> = (args: {
  request: Request;
  user: SessionUser;
  params: P;
}) => Promise<Response>;

/** Wraps a route handler: checks the origin, authenticates, passes on the params and answers errors in the API format. */
export function authed<P = Record<string, never>>(handler: AuthedHandler<P>) {
  return (request: Request, context: RouteContext<P>): Promise<Response> =>
    withRequestLog(request, async () => {
      try {
        assertOwnOrigin(request);
        const user = await requireUser(request);
        return await handler({ request, user, params: await context.params });
      } catch (error) {
        return toResponse(error);
      }
    });
}
