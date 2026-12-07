import { Router } from "express";
import type { Request, Response } from "express";
import type { ZodType } from "zod";
import { validateFields } from "@/lib/middleware";
import { errorFromCause, success } from "@/lib/responseFormat";

export function mvRoute(method: "get" | "post" | "put" | "delete", schema: Record<string, ZodType>, handler: (req: Request) => unknown | Promise<unknown>, source: "body" | "query" = "body") {
  const execute = async (req: Request, res: Response) => {
    try { res.json(success(await handler(req))); }
    catch (cause) { const result = errorFromCause(cause); res.status(result.code).json(result); }
  };
  const router = Router();
  return Object.keys(schema).length ? router[method]("/", validateFields(schema, source), execute) : router[method]("/", execute);
}
