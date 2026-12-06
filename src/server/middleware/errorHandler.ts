import { Request, Response, NextFunction } from "express";
import multer from "multer";
import { ENV } from "../config/env";

export function centralErrorHandler(
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
) {
  let statusCode = typeof err?.statusCode === "number" ? err.statusCode : 500;
  let errorCode = err?.code || "INTERNAL_SERVER_ERROR";
  let rawMessage = err?.message || "An unexpected system error occurred.";

  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      statusCode = 413;
      errorCode = "FILE_TOO_LARGE";
      rawMessage = "Uploaded file exceeds the maximum allowed size limit.";
    } else {
      statusCode = 400;
      errorCode = err.code || "INVALID_UPLOAD";
      rawMessage = err.message || "Invalid multipart file upload request.";
    }
  }

  const isProdInternalError = ENV.NODE_ENV === "production" && statusCode >= 500 && !err?.expose;
  const errorMessage = isProdInternalError
    ? "An unexpected internal server error occurred."
    : rawMessage;

  // Safe structured error logging (omitting tokens/passwords)
  if (statusCode >= 500) {
    console.error(`[SERVER ERROR] [${req.method} ${req.path}] Status: ${statusCode} Code: ${errorCode}`, {
      message: rawMessage,
      stack: ENV.NODE_ENV === "development" ? err?.stack : undefined
    });
  } else {
    console.warn(`[CLIENT ERROR] [${req.method} ${req.path}] Status: ${statusCode} Code: ${errorCode}: ${rawMessage}`);
  }

  if (res.headersSent) {
    return next(err);
  }

  return res.status(statusCode).json({
    success: false,
    error: {
      code: errorCode,
      message: errorMessage,
      ...(ENV.NODE_ENV === "development" && statusCode >= 500 ? { debug: err?.stack } : {})
    }
  });
}
