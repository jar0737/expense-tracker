import { toNextJsHandler } from "better-auth/next-js";
import { auth } from "@/server/auth/auth";
import { toApiErrorResponse } from "@/server/auth/response";

const handler = toNextJsHandler(auth);

export async function GET(request: Request) {
  return toApiErrorResponse(await handler.GET(request));
}

export async function POST(request: Request) {
  return toApiErrorResponse(await handler.POST(request));
}
