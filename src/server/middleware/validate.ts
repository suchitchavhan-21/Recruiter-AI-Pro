import { Request, Response, NextFunction } from "express";
import { z, ZodSchema, ZodError } from "zod";

export const safeProfilePhotoSchema = z
  .string()
  .max(700_000, "Profile photo payload must not exceed ~500KB.")
  .refine(
    (val) => {
      const trimmed = val.trim();
      if (!trimmed) return true;
      if (/^\/assets\/[a-zA-Z0-9_.\-/]+$/.test(trimmed)) return true;
      if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) return true;
      try {
        const parsed = new URL(trimmed);
        return parsed.protocol === "https:" && trimmed.length <= 512;
      } catch {
        return false;
      }
    },
    { message: "Profile photo must be a safe /assets path, HTTPS image URL, or PNG/JPEG/WEBP data URL (<= 500KB)." }
  );

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        const issues = error.issues.map((i) => ({
          field: i.path.join("."),
          message: i.message
        }));

        return res.status(400).json({
          success: false,
          error: {
            code: "VALIDATION_ERROR",
            message: issues[0]?.message || "Invalid request payload parameters.",
            details: issues
          }
        });
      }
      return res.status(400).json({
        success: false,
        error: {
          code: "MALFORMED_REQUEST",
          message: "Request payload could not be validated."
        }
      });
    }
  };
}

export function validateQuery<T>(schema: ZodSchema<T>) {
  return (req: Request, res: Response, next: NextFunction) => {
    try {
      req.query = schema.parse(req.query) as any;
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        return res.status(400).json({
          success: false,
          error: {
            code: "QUERY_VALIDATION_ERROR",
            message: error.issues[0]?.message || "Invalid query parameters.",
            details: error.issues
          }
        });
      }
      return res.status(400).json({
        success: false,
        error: {
          code: "MALFORMED_QUERY",
          message: "Query parameters could not be validated."
        }
      });
    }
  };
}

export interface PaginationParams {
  limit: number;
  offset: number;
}

export function parsePaginationQuery(
  query: Record<string, any>,
  defaultLimit = 50,
  maxLimit = 200
): PaginationParams {
  const limitRaw = parseInt(String(query?.limit ?? defaultLimit), 10);
  const offsetRaw = parseInt(String(query?.offset ?? "0"), 10);
  const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(maxLimit, limitRaw)) : defaultLimit;
  const offset = Number.isFinite(offsetRaw) ? Math.max(0, offsetRaw) : 0;
  return { limit, offset };
}
