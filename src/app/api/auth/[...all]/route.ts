import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/server/auth/auth";
import { toApiErrorResponse } from "@/server/auth/response";
import { withRequestLog } from "@/server/request-log";

const handler = toNextJsHandler(auth);

export function GET(request: Request) {
  return withRequestLog(request, async () => toApiErrorResponse(await handler.GET(request)));
}

export function POST(request: Request) {
  return withRequestLog(request, async () => toApiErrorResponse(await handler.POST(request)));
}
