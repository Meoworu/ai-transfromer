import { Router } from "express";
import type { Request, Response } from "express";
import type { ZodType } from "zod";
import { validateFields } from "@/lib/middleware";
import { errorFromCause, success } from "@/lib/responseFormat";

export function mvRoute(method: "get" | "post" | "put" | "delete", schema: Record<string, ZodType>, handler: (req: Request) => unknown | Promise<unknown>, source: "body" | "query" = "body") {
  return Router()[method]("/", validateFields(schema, source), async (req, res: Response) => {
    try { res.json(success(await handler(req))); }
    catch (cause) { const result = errorFromCause(cause); res.status(result.code).json(result); }
  });
}
