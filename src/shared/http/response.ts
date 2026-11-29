import { unstable_rethrow } from "next/navigation";
import { NextResponse } from "next/server";
import { ZodError, z } from "zod";
import { isAppError } from "./errors";

export function jsonOk<T>(data: T, status = 200): NextResponse {
  return NextResponse.json(data, { status });
}

export function handleRouteError(error: unknown): NextResponse {
  unstable_rethrow(error);

  if (isAppError(error)) {
    return NextResponse.json(
      {
        error: {
          code: error.code,
          message: error.message,
          ...(error.details !== undefined ? { details: error.details } : {}),
        },
      },
      { status: error.statusCode },
    );
  }

  if (error instanceof ZodError) {
    const flattened = z.flattenError(error);
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Dados inválidos.",
          details: flattened,
        },
      },
      { status: 400 },
    );
  }

  console.error("[API_UNHANDLED_ERROR]", error);
  return NextResponse.json(
    {
      error: {
        code: "INTERNAL_ERROR",
        message: "Erro interno no servidor.",
      },
    },
    { status: 500 },
  );
}
