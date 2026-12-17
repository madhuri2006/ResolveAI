import {
  Request,
  Response,
  NextFunction,
  ErrorRequestHandler,
} from "express";
import { ZodError } from "zod";
import { env } from "../config/env";

export function notFoundHandler(
  req: Request,
  res: Response,
  _next?: NextFunction
) {
  res.status(404).json({
    success: false,
    message: "The requested API route was not found.",
    ...(env.NODE_ENV === "development" && {
      route: `${req.method} ${req.originalUrl}`,
    }),
  });
}

export const errorHandler: ErrorRequestHandler = (
  error: any,
  _req,
  res,
  _next
) => {
  if (res.headersSent) return;

  let statusCode = 500;
  let message = "Internal server error";
  let details: Record<string, unknown> | undefined;

  const syntaxError = error as SyntaxError & { status?: number };

  if (
    error instanceof SyntaxError &&
    syntaxError.status === 400 &&
    "body" in error
  ) {
    statusCode = 400;
    message = "Invalid JSON request body.";
  } else if (error instanceof ZodError) {
    statusCode = 400;
    message = "Request validation failed.";
    details = error.flatten() as Record<string, unknown>;
  } else if (typeof error?.code === "string") {
    switch (error.code) {
      case "P2002":
        statusCode = 409;
        message = "A record with this information already exists.";
        break;
      case "P2025":
        statusCode = 404;
        message = "The requested record was not found.";
        break;
      case "P2003":
        statusCode = 400;
        message = "The request references an invalid related record.";
        break;
      default:
        statusCode = 500;
        message = "A database operation failed.";
    }
  } else {
    const candidateStatus = Number(
      error?.statusCode ?? error?.status
    );

    if (
      Number.isInteger(candidateStatus) &&
      candidateStatus >= 400 &&
      candidateStatus <= 599
    ) {
      statusCode = candidateStatus;

      if (
        candidateStatus < 500 &&
        typeof error?.message === "string"
      ) {
        message = error.message;
      }
    }
  }

  if (statusCode >= 500) {
    console.error("API Error:", error);
  } else if (env.NODE_ENV === "development") {
    console.warn("Request Error:", error?.message ?? error);
  }

  return res.status(statusCode).json({
    success: false,
    message,
    ...(details !== undefined ? { details } : {}),
    ...(env.NODE_ENV === "development" &&
      statusCode >= 500
      ? { error: error?.message ?? "Unknown error" }
      : {}),
  });
};