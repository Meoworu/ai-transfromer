import { Router } from "express";
import { z } from "zod";
import { validateFields } from "@/lib/middleware";
import { errorFromCause } from "@/lib/responseFormat";
import * as store from "@/utils/mv/store";
import { createReadStream } from "@toonflow/file";
export default Router().get("/", validateFields({ projectId: z.uuid(), path: z.string().min(1).max(2048), download: z.enum(["0", "1"]).optional() }, "query"), async (req, res) => {
  try {
    const file = await store.resolveMediaPath(req.query.projectId as string, req.query.path as string);
    const range = req.headers.range?.match(/^bytes=(\d*)-(\d*)$/);
    const name = file.relativePath.split("/").pop() ?? "media";
    const extension = name.split(".").pop()?.toLowerCase();
    const mimeTypes: Record<string, string> = { mp4: "video/mp4", webm: "video/webm", mp3: "audio/mpeg", wav: "audio/wav", m4a: "audio/mp4", aac: "audio/aac", ogg: "audio/ogg", flac: "audio/flac", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };
    res.setHeader("Accept-Ranges", "bytes"); res.setHeader("Content-Type", mimeTypes[extension ?? ""] ?? "application/octet-stream");
    if (req.query.download === "1") res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(name)}`);
    if (range) { const start = Number(range[1] || 0); const end = Math.min(Number(range[2] || file.size - 1), file.size - 1); if (start > end || start >= file.size) { res.status(416).end(); return; } res.status(206).setHeader("Content-Range", `bytes ${start}-${end}/${file.size}`); res.setHeader("Content-Length", end - start + 1); createReadStream(file.path, { start, end }).pipe(res); }
    else { res.setHeader("Content-Length", file.size); createReadStream(file.path).pipe(res); }
  } catch (cause) { const result = errorFromCause(cause); res.status(result.code).json(result); }
});
