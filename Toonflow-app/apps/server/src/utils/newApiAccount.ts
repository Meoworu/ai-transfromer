import { AsyncLocalStorage } from "node:async_hooks";
import { createCipheriv, publicEncrypt, randomBytes, constants } from "node:crypto";
import { isIP } from "node:net";
import type { TLSSocket } from "node:tls";
import type { Request, RequestHandler, Response } from "express";
import { z } from "zod";
import { success } from "@/lib/responseFormat";
import { getAppOrigin } from "@/utils/mcp/control";
import { isMobileLinkRequest } from "@/utils/mobileLink";
import { getRuntimePlatform, getServerPort } from "@/lib/platform";
import type { NewApiAccountConfig, NewApiLoginResult, NewApiUser } from "@/utils/channel/types";

const sessionCookie = "toonflowNewApiSession";
const challengeCookie = "toonflowNewApiChallenge";
const sessionLifetime = 8 * 60 * 60 * 1000;
const accountCacheLifetime = 15000;
const modelsCacheLifetime = 15000;
const sessionLimit = 1024;
const emailSchema = z.email().max(50);
const userSchema = z.object({ id: z.number().int().positive(), email: emailSchema.optional().or(z.literal("")), username: z.string(), display_name: z.string(), quota: z.number().finite() });
const toonflowModelSchema = z.object({
  model_id: z.string().min(1),
  display_name: z.string().min(1),
  provider: z.string(),
  protocol: z.string(),
  image_protocol: z.string().optional(),
  video_protocol: z.string().optional(),
  audio_protocol: z.string().optional(),
  capabilities: z.array(z.string()),
  max_reference_images: z.number().int().min(0).max(32).optional(),
  supports_native_mask: z.boolean().optional(),
  image_sizes: z.array(z.string()).optional(),
  image_ratios: z.array(z.string()).optional(),
  video_modes: z.array(z.string()).optional(),
  video_ratios: z.array(z.string()).optional(),
  duration_resolution_map: z.array(z.object({
    duration: z.array(z.number().int().positive()),
    resolution: z.array(z.string().min(1)),
  })).optional(),
  video_audio: z.enum(["none", "always", "optional"]).optional(),
  voices: z.array(z.object({ title: z.string(), voice: z.string() })).optional(),
  audio_formats: z.array(z.string()).optional(),
  reasoning_levels: z.array(z.string()).optional(),
});
const bundleSchema = z.object({ access_token: z.string().min(1), session: z.object({ sid: z.string().min(1), expires_at: z.number().int() }), user: userSchema });
const envelopeSchema = z.object({ success: z.boolean(), data: z.unknown().optional(), message: z.string().optional(), code: z.string().optional() });
const relayErrorSchema = z.object({ error: z.object({ message: z.string().optional(), code: z.string().optional() }) });
const challengeSchema = z.object({
  require_verification: z.literal(true), flow_token: z.string().min(1), expires_at: z.number().int(),
  methods: z.array(z.object({ method: z.string(), available: z.boolean() })),
});

export type ToonflowModelItem = z.infer<typeof toonflowModelSchema>;
type Session = {
  sid: string; accessToken: string; refreshToken: string; user: NewApiUser; expiresAt: number; revoked?: boolean;
  refreshing?: Promise<void>; ensuringKey?: Promise<NonNullable<NewApiUser["toonflowKeyStatus"]>>; keyRetryAt?: number;
  readingAccount?: Promise<NewApiUser | null>; accountSyncedAt?: number;
  listingModels?: Promise<ToonflowModelItem[] | null>; cachedModels?: { items: ToonflowModelItem[]; expiresAt: number };
};
type Challenge = { email: string; flowToken: string; expiresAt: number };
const sessions = new Map<string, Session>();
const challenges = new Map<string, Challenge>();
const accountClientAddress = new AsyncLocalStorage<string>();
const upstreamRetryAt = new Map<string, number>();
const accountHttpContext = new AsyncLocalStorage<Request>();
const requestTransport = new WeakMap<Request, { remoteAddress: string; encrypted: boolean }>();
// 目录查询的总时限，必须小于前端 15 秒的读取超时，超时后仍要返回本地模型。
const catalogBudget = 9000;
const catalogDeadline = new AsyncLocalStorage<AbortSignal>();

export const newApiAccountContext: RequestHandler = (req, _res, next) => {
  // 后台媒体任务可能晚于 HTTP 响应执行，连接关闭后 socket 的地址信息不再可靠。
  requestTransport.set(req, {
    remoteAddress: req.socket.remoteAddress ?? "",
    encrypted: (req.socket as TLSSocket).encrypted === true,
  });
  accountHttpContext.run(req, next);
};

function fail(status: number, message: string): never {
  throw Object.assign(new Error(message), { status });
}

function newApiUrl() {
  let url: URL;
  try { url = new URL(process.env.TOONFLOW_NEW_API_URL ?? "http://127.0.0.1:3000"); }
  catch { return fail(503, "New API 服务地址无效，请检查 TOONFLOW_NEW_API_URL"); }
  const localHttp = url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if ((!localHttp && url.protocol !== "https:") || url.username || url.password || url.search || url.hash) {
    fail(503, "New API 服务地址必须使用 HTTPS 或本机 HTTP");
  }
  const runtime = getRuntimePlatform();
  if (localHttp && !runtime.desktop && !runtime.mobile && Number(url.port || 80) === getServerPort()) {
    fail(503, "New API 与 Toonflow Server 不能使用同一端口，请配置 TOONFLOW_NEW_API_URL");
  }
  return url;
}

async function request(path: string, options: { body?: unknown; session?: Session; action?: "refresh" | "logout" } = {}) {
  const base = newApiUrl();
  const method = options.body !== undefined || options.action ? "POST" : "GET";
  const routePath = path.split("?")[0]!;
  const retryKey = `${base.href}:${method}:${routePath}:${options.session?.sid ?? accountClientAddress.getStore() ?? "anonymous"}`;
  const retryAt = upstreamRetryAt.get(retryKey) ?? 0;
  if (retryAt > Date.now()) fail(429, `New API 请求已限流，请等待 ${Math.ceil((retryAt - Date.now()) / 1000)} 秒后重试`);
  const headers = new Headers({ Accept: "application/json" });
  const clientAddress = accountClientAddress.getStore();
  if (clientAddress) headers.set("X-Forwarded-For", clientAddress);
  if (options.body !== undefined) headers.set("Content-Type", "application/json");
  if (options.session) {
    headers.set("Authorization", `Bearer ${options.session.accessToken}`);
    if (options.action) {
      headers.set("Origin", base.origin);
      headers.set("X-Auth-Session", options.session.sid);
      headers.set("Cookie", `new_api_refresh=${options.session.refreshToken}`);
    }
  }
  let response: globalThis.Response;
  try {
    response = await fetch(`${base.href.replace(/\/$/, "")}${path}`, {
      method,
      headers, body: options.body === undefined ? undefined : JSON.stringify(options.body),
      redirect: "error", signal: AbortSignal.any([AbortSignal.timeout(8000), ...(catalogDeadline.getStore() ? [catalogDeadline.getStore()!] : [])]),
    });
  } catch { return fail(503, "无法连接 New API，请检查服务地址和运行状态"); }
  if (response.status === 429) {
    const hint = response.headers.get("Retry-After");
    const seconds = hint === null ? NaN : Number(hint);
    const retryTime = Number.isFinite(seconds) && seconds > 0 ? Date.now() + seconds * 1000 : Date.parse(hint ?? "");
    const nextRetryAt = Number.isFinite(retryTime) && retryTime > Date.now() ? retryTime : Date.now() + 60000;
    for (const [key, expiresAt] of upstreamRetryAt) if (expiresAt <= Date.now()) upstreamRetryAt.delete(key);
    if (upstreamRetryAt.size >= sessionLimit) upstreamRetryAt.delete(upstreamRetryAt.keys().next().value!);
    upstreamRetryAt.set(retryKey, nextRetryAt);
    fail(429, `New API 请求已限流，请等待 ${Math.ceil((nextRetryAt - Date.now()) / 1000)} 秒后重试`);
  }
  if (response.status >= 500) fail(503, "New API 服务暂时不可用");
  const payload: unknown = await response.json().catch(() => undefined);
  if (response.status === 404 && path.startsWith("/api/user/self/integrations/toonflow/")) {
    fail(503, "New API 后端尚未加载 Toonflow 集成接口，请更新并重启 New API 后端");
  }
  const result = envelopeSchema.safeParse(payload);
  if (!result.success) {
    const relayError = relayErrorSchema.safeParse(payload);
    if (!response.ok && relayError.success) {
      if (relayError.data.error.message?.startsWith("Invalid URL (")) {
        fail(503, "New API 后端尚未加载 Toonflow 集成接口，请更新并重启 New API 后端");
      }
      return { success: false, ok: false, data: undefined, message: relayError.data.error.message, code: relayError.data.error.code,
        status: response.status, headers: response.headers };
    }
    fail(502, "New API 返回了无效响应");
  }
  if (!response.ok && result.data.message?.startsWith("Invalid URL (")) {
    fail(503, "New API 后端尚未加载 Toonflow 集成接口，请更新并重启 New API 后端");
  }
  return { ...result.data, ok: response.ok && result.data.success, status: response.status, headers: response.headers };
}

function emailUsername() {
  return `tf_${randomBytes(8).toString("hex")}`;
}

function readUser(data: unknown, expectedEmail: string): NewApiUser {
  const user = userSchema.safeParse(data);
  if (!user.success) fail(401, "New API 未返回有效账号信息");
  return { id: user.data.id, email: expectedEmail, name: user.data.display_name || user.data.username, quota: user.data.quota };
}

function readBundle(data: unknown, headers: Headers, expectedEmail: string) {
  const bundle = bundleSchema.safeParse(data);
  const refreshToken = headers.getSetCookie().map(value => /^new_api_refresh=([A-Za-z0-9._-]+);/.exec(value)?.[1]).find(Boolean);
  if (!bundle.success || !refreshToken) fail(502, "New API 未返回有效登录会话");
  return { sid: bundle.data.session.sid, accessToken: bundle.data.access_token, refreshToken,
    user: readUser(bundle.data.user, expectedEmail), expiresAt: bundle.data.session.expires_at * 1000 };
}

function cookieOptions(origin: string, path = "/api") {
  return { httpOnly: true, sameSite: "strict" as const, secure: origin.startsWith("https://"), path };
}

function clearSessionCookie(req: Request, res: Response) {
  const origin = getAppOrigin(req);
  res.clearCookie(sessionCookie, cookieOptions(origin, "/api/account"));
  res.clearCookie(sessionCookie, cookieOptions(origin, "/api"));
}

function key(req: Request, name: string) {
  const values = (req.get("cookie") ?? "").split(";").map(value => value.trim()).filter(value => value.startsWith(`${name}=`));
  const value = values.length === 1 ? values[0]!.slice(name.length + 1) : "";
  return /^[a-f0-9]{64}$/.test(value) ? value : "";
}

function remember<T extends { expiresAt: number }>(entries: Map<string, T>, name: string, value: T, req: Request, res: Response) {
  const now = Date.now();
  const previousId = key(req, name);
  if (name === sessionCookie) {
    const previous = sessions.get(previousId);
    if (previous) previous.revoked = true;
  }
  entries.delete(previousId);
  for (const [id, entry] of entries) if (entry.expiresAt <= now) entries.delete(id);
  if (entries.size >= sessionLimit) fail(503, "当前登录请求过多，请稍后重试");
  if (value.expiresAt <= now) fail(401, "登录已过期，请重试");
  const id = randomBytes(32).toString("hex");
  const origin = getAppOrigin(req);
  entries.set(id, value);
  if (name === sessionCookie) res.clearCookie(sessionCookie, cookieOptions(origin, "/api/account"));
  res.cookie(name, id, { ...cookieOptions(origin, name === sessionCookie ? "/api" : "/api/account"), maxAge: value.expiresAt - now });
}

function getSession(req: Request) {
  const id = key(req, sessionCookie);
  const session = sessions.get(id);
  if (session && !session.revoked && session.expiresAt > Date.now()) return session;
  sessions.delete(id);
  return undefined;
}

const keyStatusSchema = z.object({
  status: z.enum(["active", "disabled", "missing"]),
  group: z.string().optional(),
  user_group: z.string().optional(),
});

function isKeyGroupSynced(data: z.infer<typeof keyStatusSchema>) {
  return !data.user_group || data.group === data.user_group;
}

async function ensureToonflowKey(session: Session, required = false): Promise<NonNullable<NewApiUser["toonflowKeyStatus"]>> {
  try {
    session.ensuringKey ??= (async () => {
      // 查询已有绑定且分组一致时直接返回，不消耗创建或同步接口的限额。
      let existing = await request("/api/user/self/integrations/toonflow/token", { session });
      if (existing.status === 401) {
        await refreshAccessToken(session);
        existing = await request("/api/user/self/integrations/toonflow/token", { session });
      }
      if (existing.status === 401) fail(401, "New API 登录已过期，请重新登录");
      const status = keyStatusSchema.safeParse(existing.data);
      if (!existing.ok || !status.success) fail(503, "无法读取专属 API Key 状态，请稍后重试");
      if (status.data.status !== "missing" && isKeyGroupSynced(status.data)) return status.data.status;
      if ((session.keyRetryAt ?? 0) > Date.now()) fail(429, "专属 API Key 开通过于频繁，请稍后再试");
      session.keyRetryAt = Date.now() + 60000;
      let result = await request("/api/user/self/integrations/toonflow/token", { body: {}, session });
      if (result.status === 401) {
        await refreshAccessToken(session);
        result = await request("/api/user/self/integrations/toonflow/token", { body: {}, session });
      }
      if (result.status === 401) fail(401, "New API 登录已过期，请重新登录");
      if (!result.ok) {
        if (result.message === "Maximum number of tokens reached") fail(409, "New API 的 API Key 数量已达上限，请先删除不使用的 Key 后重试");
        fail(503, "专属 API Key 开通失败，请稍后重试");
      }
      const parsed = z.object({ key_id: z.number().int().positive(), status: z.enum(["active", "disabled"]) }).safeParse(result.data);
      if (!parsed.success) fail(502, "New API 返回了无效的专属 Key 状态");
      session.keyRetryAt = undefined;
      session.cachedModels = undefined;
      return parsed.data.status;
    })().finally(() => { session.ensuringKey = undefined; });
    return await session.ensuringKey;
  } catch (error) {
    if (required || (error as { status?: number }).status === 401) throw error;
    return "pending";
  }
}

export async function retryToonflowKey(req: Request) {
  const sessionId = key(req, sessionCookie);
  const session = getSession(req);
  if (!session) fail(401, "New API 登录会话已失效");
  let status: NonNullable<NewApiUser["toonflowKeyStatus"]>;
  try { status = await ensureToonflowKey(session, true); }
  catch (error) {
    if ((error as { status?: number }).status !== 401) throw error;
    if (sessions.get(sessionId) === session) sessions.delete(sessionId);
    fail(401, "New API 登录已过期，请重新登录");
  }
  if (session.revoked || sessions.get(sessionId) !== session || session.expiresAt <= Date.now()) {
    fail(401, "New API 登录会话已失效");
  }
  session.user.toonflowKeyStatus = status;
  session.accountSyncedAt = Date.now();
  session.cachedModels = undefined;
  return { toonflowKeyStatus: status };
}

async function readToonflowKeyStatus(session: Session): Promise<NonNullable<NewApiUser["toonflowKeyStatus"]>> {
  try {
    const result = await request("/api/user/self/integrations/toonflow/token", { session });
    const parsed = keyStatusSchema.safeParse(result.data);
    if (!result.ok || !parsed.success) return "pending";
    if (parsed.data.status !== "missing" && !isKeyGroupSynced(parsed.data)) {
      return await ensureToonflowKey(session);
    }
    return parsed.data.status;
  } catch { return "pending"; }
}

async function finishLogin(result: Awaited<ReturnType<typeof request>>, email: string, req: Request, res: Response): Promise<NewApiLoginResult> {
  const bundle = readBundle(result.data, result.headers, email);
  bundle.expiresAt = Math.min(bundle.expiresAt, Date.now() + sessionLifetime);
  const session: Session = { ...bundle };
  session.user.toonflowKeyStatus = await ensureToonflowKey(session);
  session.accountSyncedAt = Date.now();
  remember(sessions, sessionCookie, session, req, res);
  challenges.delete(key(req, challengeCookie));
  res.clearCookie(challengeCookie, cookieOptions(getAppOrigin(req), "/api/account"));
  return { user: session.user, verificationRequired: false };
}

async function passwordFields(password: string) {
  const result = await request("/api/user/login/encryption-key");
  const data = z.object({ enabled: z.boolean(), kid: z.string().optional(), public_key: z.string().optional() }).safeParse(result.data);
  if (!result.ok || !data.success) fail(502, "无法读取 New API 的密码登录配置");
  if (!data.data.enabled) return { password };
  const { kid, public_key: publicKey } = data.data;
  if (!kid || !publicKey) fail(502, "New API 密码加密配置无效");
  const options = { key: publicKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" };
  try {
    const plain = Buffer.from(password);
    let encrypted: string;
    try { encrypted = publicEncrypt(options, plain).toString("base64"); }
    catch {
      const secret = randomBytes(32);
      const nonce = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", secret, nonce);
      cipher.setAAD(Buffer.from(`password-v2:${kid}`));
      const ciphertext = Buffer.concat([cipher.update(plain), cipher.final(), cipher.getAuthTag()]);
      const wrapped = publicEncrypt({ ...options, oaepLabel: Buffer.from("password-v2") }, secret);
      encrypted = ["v2", wrapped.toString("base64"), nonce.toString("base64"), ciphertext.toString("base64")].join(".");
    }
    return { password_encrypted: encrypted, encryption_key_id: kid };
  } catch { return fail(502, "无法加密发往 New API 的密码"); }
}

export function emailInput() { return z.string().trim().toLowerCase().pipe(emailSchema); }

export async function accountConfig(): Promise<NewApiAccountConfig> {
  const info = await request("/api/status");
  const parsed = z.object({ register_enabled: z.boolean(), password_register_enabled: z.boolean(), email_verification: z.boolean(), turnstile_check: z.boolean() }).safeParse(info.data);
  if (!info.ok || !parsed.success) fail(502, "无法读取 New API 账号设置");
  const data = parsed.data;
  return { registrationEnabled: data.register_enabled && data.password_register_enabled,
    emailVerificationEnabled: data.email_verification, turnstileEnabled: data.turnstile_check };
}

async function checkRegistration() {
  const config = await accountConfig();
  if (config.turnstileEnabled) fail(403, "New API 启用了 Turnstile，请先完成安全验证");
  if (!config.registrationEnabled) fail(403, "New API 暂未开放注册");
}

export async function sendEmailCode(email: string) {
  const config = await accountConfig();
  await checkRegistration();
  if (!config.emailVerificationEnabled) fail(400, "New API 当前未启用邮箱验证码");
  const result = await request(`/api/verification?${new URLSearchParams({ email })}`);
  if (!result.ok) fail(400, "无法发送验证码，请确认邮箱可用后稍后重试");
}

export async function registerAccount(email: string, password: string, code: string) {
  const config = await accountConfig();
  await checkRegistration();
  if (config.emailVerificationEnabled && !code) fail(400, "请输入邮箱验证码");
  const result = await request("/api/user/register", { body: { username: emailUsername(), email, password,
    ...(config.emailVerificationEnabled ? { verification_code: code } : {}) } });
  if (!result.ok) fail(400, "注册失败，请检查邮箱、验证码和用户名");
}

export async function loginAccount(email: string, password: string, req: Request, res: Response): Promise<NewApiLoginResult> {
  if ((await accountConfig()).turnstileEnabled) fail(403, "New API 启用了 Turnstile，请先完成安全验证");
  const fields = await passwordFields(password);
  let result = await request("/api/user/login", { body: { username: email, ...fields } });
  if (!result.ok) fail(401, "邮箱或密码错误，或 New API 要求额外的安全验证");
  const challenge = challengeSchema.safeParse(result.data);
  if (!challenge.success) return finishLogin(result, email, req, res);
  if (!challenge.data.methods.some(method => method.method === "2fa" && method.available)) {
    fail(403, "该账号需要使用通行密钥，请在 New API 管理登录方式");
  }
  const { flow_token: flowToken, expires_at: expiresAt } = challenge.data;
  remember(challenges, challengeCookie, { email, flowToken, expiresAt: expiresAt * 1000 }, req, res);
  return { verificationRequired: true };
}

export async function verifyAccount(code: string, req: Request, res: Response): Promise<NewApiLoginResult> {
  const challenge = challenges.get(key(req, challengeCookie));
  if (!challenge || challenge.expiresAt <= Date.now()) fail(401, "安全验证已过期，请重新登录");
  const result = await request("/api/user/login/verify", { body: { method: "2fa", code, flow_token: challenge.flowToken } });
  if (!result.ok) fail(401, "验证码无效，请重试或重新登录");
  return finishLogin(result, challenge.email, req, res);
}

export async function readAccount(req: Request) {
  const session = getSession(req);
  if (!session) return null;
  if (session.accountSyncedAt && Date.now() - session.accountSyncedAt < accountCacheLifetime) {
    return { ...session.user };
  }
  session.readingAccount ??= readAccountSession(req).finally(() => { session.readingAccount = undefined; });
  return session.readingAccount;
}

async function readAccountSession(req: Request) {
  const sessionId = key(req, sessionCookie);
  const session = getSession(req);
  if (!session) return null;
  const isActive = () => !session.revoked && sessions.get(sessionId) === session && session.expiresAt > Date.now();
  const currentAccess = session.accessToken;
  let result: Awaited<ReturnType<typeof request>>;
  try {
    result = await request("/api/user/self", { session });
  } catch (error) {
    if ((error as { status?: number }).status === 429 && isActive()) return { ...session.user, quotaAvailable: false };
    throw error;
  }
  if (!isActive()) return null;
  if (result.status === 401 && session.accessToken === currentAccess) {
    try { await refreshAccessToken(session); }
    catch (error) {
      if ((error as { status?: number }).status === 429 && isActive()) return { ...session.user, quotaAvailable: false };
      if ((error as { status?: number }).status !== 401) throw error;
      if (sessions.get(sessionId) === session) sessions.delete(sessionId);
      return null;
    }
  }
  if (!isActive()) return null;
  if (result.status === 401 && session.accessToken !== currentAccess) {
    try { result = await request("/api/user/self", { session }); }
    catch (error) {
      if ((error as { status?: number }).status === 429 && isActive()) return { ...session.user, quotaAvailable: false };
      throw error;
    }
  }
  if (!isActive()) return null;
  if (result.status === 401 || result.status === 403) {
    if (sessions.get(sessionId) === session) sessions.delete(sessionId);
    return null;
  }
  if (!result.ok) fail(502, "无法读取 New API 账号信息");
  const user = readUser(result.data, session.user.email);
  if (user.id !== session.user.id) fail(401, "New API 登录会话已变更");
  const keyStatus = await readToonflowKeyStatus(session);
  if (!isActive()) return null;
  const resolvedStatus = keyStatus === "pending" && session.user.toonflowKeyStatus && session.user.toonflowKeyStatus !== "pending"
    ? session.user.toonflowKeyStatus : keyStatus;
  session.user = { ...user, toonflowKeyStatus: resolvedStatus };
  session.accountSyncedAt = Date.now();
  return { ...session.user };
}

function isSessionAuthFailure(code?: string) {
  return Boolean(code && (code.startsWith("AUTH_") || code.startsWith("ACCESS_TOKEN_")));
}

function resolveWorkspaceClientAddress(req: Request) {
  const origin = getAppOrigin(req);
  const transport = requestTransport.get(req);
  const remoteAddress = transport?.remoteAddress ?? req.socket.remoteAddress ?? "";
  const localRequest = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(remoteAddress);
  const secureRequest = (transport?.encrypted ?? (req.socket as TLSSocket).encrypted === true) || (localRequest && origin.startsWith("https://"));
  if (!secureRequest && !localRequest) fail(403, "远程账号登录需要 HTTPS");
  if (req.get("x-toonflow-workspace") !== "1" || req.res?.locals.multiTenantWeb) fail(403, "只允许 Toonflow 页面访问账号接口");
  if (isMobileLinkRequest(req)) fail(403, "设备互联不能访问账号认证接口");
  const peer = remoteAddress.replace(/^::ffff:(?=\d+\.)/i, "");
  const forwarded = isIP(peer) && peer === process.env.TOONFLOW_ACCOUNT_TRUSTED_PROXY ? req.get("x-forwarded-for")?.trim() : undefined;
  // 只接受指定代理覆盖写入的单个地址，其他请求使用连接对端地址。
  const clientAddress = forwarded && isIP(forwarded) ? forwarded : peer;
  return isIP(clientAddress) ? clientAddress : "";
}

export async function listToonflowModels(req: Request) {
  const sessionId = key(req, sessionCookie);
  const session = getSession(req);
  if (!session) return null;
  if (session.cachedModels && session.cachedModels.expiresAt > Date.now()) {
    return session.cachedModels.items;
  }
  session.listingModels ??= fetchToonflowModels(sessionId, session).finally(() => { session.listingModels = undefined; });
  return session.listingModels;
}

async function fetchToonflowModels(sessionId: string, session: Session) {
  const isActive = () => !session.revoked && sessions.get(sessionId) === session && session.expiresAt > Date.now();
  const dropSession = () => {
    if (sessions.get(sessionId) === session) sessions.delete(sessionId);
  };
  if (session.user.toonflowKeyStatus === "pending") {
    session.user.toonflowKeyStatus = await ensureToonflowKey(session);
    if (!isActive()) return null;
  }
  if (!isActive()) return null;
  let result = await request("/api/user/self/integrations/toonflow/models", { session });
  if (!isActive()) return null;
  if (result.status === 401 && isSessionAuthFailure(result.code)) {
    try { await refreshAccessToken(session); }
    catch (error) {
      if ((error as { status?: number }).status !== 401) throw error;
      dropSession();
      return null;
    }
    if (!isActive()) return null;
    result = await request("/api/user/self/integrations/toonflow/models", { session });
    if (!isActive()) return null;
  }
  if (result.status === 401 && isSessionAuthFailure(result.code)) {
    dropSession();
    return null;
  }
  if (!result.ok) {
    session.cachedModels = undefined;
    const unavailable = result.message === "Toonflow integration key is unavailable";
    fail(result.status === 401 || result.status === 403 ? 403 : 502, unavailable
      ? "Toonflow 专属 API Key 尚未开通或不可用，请在账号设置中检查"
      : result.status === 401 ? "Toonflow 专属 API Key 已停用或失效，请在账号设置中检查" : result.message || "读取 New API 模型目录失败");
  }
  const parsed = z.array(toonflowModelSchema).safeParse(result.data);
  if (!parsed.success) fail(502, "New API 返回了无效的模型目录");
  if (session.user.toonflowKeyStatus !== "active") session.user.toonflowKeyStatus = "active";
  session.cachedModels = { items: parsed.data, expiresAt: Date.now() + modelsCacheLifetime };
  return parsed.data;
}

export async function readCurrentToonflowModels() {
  const req = accountHttpContext.getStore();
  if (!req) return null;
  if (req.res?.locals.multiTenantWeb || isMobileLinkRequest(req) || req.get("x-toonflow-workspace") !== "1") return null;
  if (!getSession(req)) return null;
  const clientAddress = resolveWorkspaceClientAddress(req);
  const deadline = AbortSignal.timeout(catalogBudget);
  const timedOut = new Promise<never>((_resolve, reject) => {
    deadline.addEventListener("abort", () => reject(Object.assign(new Error("New API 响应超时，暂时只显示本地模型"), { status: 503 })), { once: true });
  });
  const reading = catalogDeadline.run(deadline, () => accountClientAddress.run(clientAddress, () => listToonflowModels(req)));
  reading.catch(() => undefined);
  return Promise.race([reading, timedOut]);
}

function requireManagedRequestSession(expectedUserId?: number) {
  const req = accountHttpContext.getStore();
  if (!req || req.baseUrl === "/a2a" || req.baseUrl === "/mcp"
    || req.path.toLowerCase().startsWith("/api/agents/a2a/") || isMobileLinkRequest(req)) {
    fail(403, "当前入口暂不支持使用 New API 账号模型");
  }
  const clientAddress = resolveWorkspaceClientAddress(req);
  const sessionId = key(req, sessionCookie);
  const session = getSession(req);
  if (!session) fail(401, "请先登录 New API 账号");
  const boundUserId = expectedUserId ?? session.user.id;
  if (session.user.id !== boundUserId) fail(403, "无权访问其他 New API 账号的任务");
  const assertActiveSession = () => {
    if (session.revoked || sessions.get(sessionId) !== session || session.expiresAt <= Date.now() || session.user.id !== boundUserId) {
      fail(401, "New API 登录会话已失效，请重新登录");
    }
  };
  return { req, clientAddress, sessionId, session, boundUserId, assertActiveSession };
}

export function readCurrentNewApiUserId(): number | undefined {
  const req = accountHttpContext.getStore();
  if (!req || req.res?.locals.multiTenantWeb || isMobileLinkRequest(req) || req.get("x-toonflow-workspace") !== "1") return undefined;
  if (!getSession(req)) return undefined;
  return requireManagedRequestSession().boundUserId;
}

export async function sendToonflowIntegrationRequest(
  subPath: string,
  options: { method?: string; headers?: RequestInit["headers"]; body?: RequestInit["body"]; signal?: AbortSignal; expectedUserId?: number } = {},
) {
  const { clientAddress, sessionId, session, assertActiveSession } = requireManagedRequestSession(options.expectedUserId);
  const base = newApiUrl();
  const baseUrl = `${base.href.replace(/\/$/, "")}/api/user/self/integrations/toonflow`;
  const normalizedSubPath = subPath.startsWith("/") ? subPath : `/${subPath}`;
  const targetUrl = `${baseUrl}${normalizedSubPath}`;
  const method = options.method ?? "POST";
  const sendAttempt = () => {
    assertActiveSession();
    const headers = new Headers(options.headers);
    headers.delete("cookie");
    headers.set("Authorization", `Bearer ${session.accessToken}`);
    if (clientAddress) headers.set("X-Forwarded-For", clientAddress);
    else headers.delete("X-Forwarded-For");
    return fetch(targetUrl, { method, headers, body: options.body, signal: options.signal, redirect: "error", keepalive: false });
  };

  let response: globalThis.Response;
  try {
    response = await sendAttempt();
  } catch (error) {
    if (options.signal?.aborted) throw error;
    return fail(503, "无法连接 New API，请检查服务地址和运行状态");
  }

  if (response.status === 401) {
    const text = await response.clone().text().catch(() => "");
    let parsedPayload: unknown;
    try { parsedPayload = text ? JSON.parse(text) : undefined; } catch {}
    const envelope = envelopeSchema.safeParse(parsedPayload);
    if (envelope.success && isSessionAuthFailure(envelope.data.code)) {
      await response.body?.cancel().catch(() => undefined);
      assertActiveSession();
      try {
        await accountClientAddress.run(clientAddress, () => refreshAccessToken(session));
      } catch (error) {
        if ((error as { status?: number }).status === 401 && sessions.get(sessionId) === session) sessions.delete(sessionId);
        throw error;
      }
      assertActiveSession();
      response = await sendAttempt();
    }
  }

  if (response.status === 404 && !normalizedSubPath.includes("/videos/")) {
    const text = await response.clone().text().catch(() => "");
    if (!text || text.includes("Invalid URL (") || text.includes("404 page not found")) {
      await response.body?.cancel().catch(() => undefined);
      fail(503, "New API 后端尚未加载 Toonflow 集成接口，请更新并重启 New API 后端");
    }
  }

  if (!response.ok && (response.headers.get("content-type") ?? "").includes("application/json")) {
    const text = await response.clone().text().catch(() => "");
    let parsedPayload: unknown;
    try { parsedPayload = text ? JSON.parse(text) : undefined; } catch {}
    const envelope = envelopeSchema.safeParse(parsedPayload);
    if (envelope.success && !envelope.data.success) {
      await response.body?.cancel().catch(() => undefined);
      const message = isSessionAuthFailure(envelope.data.code)
        ? "New API 登录已过期，请重新登录"
        : envelope.data.message === "Toonflow integration key is unavailable"
          ? "Toonflow 专属 API Key 尚未开通或不可用，请在账号设置中检查"
          : envelope.data.message || "New API 模型请求失败";
      if (response.status === 401 && isSessionAuthFailure(envelope.data.code)) sessions.delete(sessionId);
      return new Response(JSON.stringify({ error: { message, code: envelope.data.code } }), {
        status: response.status,
        headers: { "content-type": "application/json", "x-should-retry": "false" },
      });
    }
  }
  return response;
}

export async function resolveToonflowCapabilityModel(modelId: string, requiredCapabilities: string[]) {
  const { req, clientAddress, session, boundUserId } = requireManagedRequestSession();
  let models = await accountClientAddress.run(clientAddress, () => listToonflowModels(req));
  if (!models) fail(401, "New API 登录已过期，请重新登录");
  const matches = (item: ToonflowModelItem) =>
    item.model_id === modelId && requiredCapabilities.every(cap => item.capabilities.includes(cap));
  let matched = models.find(matches);
  if (!matched && session.cachedModels) {
    session.cachedModels = undefined;
    models = await accountClientAddress.run(clientAddress, () => listToonflowModels(req));
    if (!models) fail(401, "New API 登录已过期，请重新登录");
    matched = models.find(matches);
  }
  if (!matched) {
    const existsWithoutCap = models.find(item => item.model_id === modelId);
    if (existsWithoutCap) fail(400, "所选模型不支持当前操作，请更换模型");
    fail(403, "当前账号无权使用所选模型，请重新选择");
  }
  return { matched, userId: boundUserId };
}

export async function resolveToonflowModel(modelId: string) {
  const { req, clientAddress, sessionId, session, boundUserId, assertActiveSession } = requireManagedRequestSession();
  let models = await accountClientAddress.run(clientAddress, () => listToonflowModels(req));
  if (!models) fail(401, "New API 登录已过期，请重新登录");
  let matched = models.find(item => item.model_id === modelId && item.protocol === "openai-completions" && item.capabilities.includes("textToText"));
  if (!matched && session.cachedModels) {
    session.cachedModels = undefined;
    models = await accountClientAddress.run(clientAddress, () => listToonflowModels(req));
    if (!models) fail(401, "New API 登录已过期，请重新登录");
    matched = models.find(item => item.model_id === modelId && item.protocol === "openai-completions" && item.capabilities.includes("textToText"));
  }
  if (!matched) fail(403, "当前账号无权使用所选模型，请重新选择");
  const base = newApiUrl();
  const baseUrl = `${base.href.replace(/\/$/, "")}/api/user/self/integrations/toonflow`;
  const targetUrl = `${baseUrl}/chat/completions`;
  const targetPathname = new URL(targetUrl).pathname;
  const transportFetch = Object.assign(async (input: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
    assertActiveSession();
    const inputRequest = typeof input === "object" && "url" in input ? input : undefined;
    const requestedUrl = new URL(inputRequest?.url ?? String(input));
    if (requestedUrl.origin !== base.origin || requestedUrl.pathname !== targetPathname) {
      fail(403, "受管模型请求目标地址无效");
    }
    const method = init?.method ?? inputRequest?.method ?? "POST";
    const body = init?.body !== undefined ? init.body : inputRequest ? await inputRequest.clone().text() : undefined;
    const signal = init?.signal === undefined ? inputRequest?.signal : init.signal;
    return sendToonflowIntegrationRequest("/chat/completions", {
      method,
      headers: init?.headers ?? inputRequest?.headers,
      body,
      signal: signal ?? undefined,
      expectedUserId: boundUserId,
    });
  }, globalThis.fetch);
  void sessionId;
  return {
    provider: { apiUrl: baseUrl, apiKey: "toonflow-session", protocol: "openai-completions" as const, models: [{ id: matched.model_id, label: matched.display_name }] },
    model: { id: matched.model_id, label: matched.display_name },
    capabilities: matched.capabilities,
    reasoningLevels: matched.reasoning_levels,
    upstreamProviderId: matched.provider || "newApi",
    baseUrl,
    transportFetch,
  };
}

async function refreshAccessToken(session: Session) {
  if (session.revoked) fail(401, "New API 登录会话已失效，请重新登录");
  session.refreshing ??= (async () => {
    const refreshed = await request("/api/user/auth/refresh", { session, action: "refresh" });
    if (!refreshed.ok) fail(refreshed.status === 401 ? 401 : 503, "无法刷新 New API 登录会话");
    const next = readBundle(refreshed.data, refreshed.headers, session.user.email);
    if (next.sid !== session.sid || next.user.id !== session.user.id) fail(401, "New API 登录会话已变更");
    Object.assign(session, { ...next, expiresAt: Math.min(next.expiresAt, session.expiresAt) });
  })().finally(() => { session.refreshing = undefined; });
  await session.refreshing;
  if (session.revoked) fail(401, "New API 登录会话已失效，请重新登录");
}

export async function logoutAccount(req: Request, res: Response) {
  const sessionId = key(req, sessionCookie);
  const session = sessions.get(sessionId);
  if (session) session.revoked = true;
  sessions.delete(sessionId);
  challenges.delete(key(req, challengeCookie));
  clearSessionCookie(req, res);
  res.clearCookie(challengeCookie, cookieOptions(getAppOrigin(req), "/api/account"));
  if (!session || session.expiresAt <= Date.now()) return;
  await session.refreshing?.catch(() => undefined);
  const result = await request("/api/user/auth/logout", { session, action: "logout" });
  if (!result.ok && result.status !== 401) fail(503, "已退出 Toonflow，暂时无法撤销 New API 会话");
}

export function accountRequest<T>(operation: (req: Request, res: Response) => T | Promise<T>) {
  return async (req: Request, res: Response) => {
    const clientAddress = resolveWorkspaceClientAddress(req);
    const result = await accountClientAddress.run(clientAddress, () => operation(req, res));
    res.set("Cache-Control", "no-store").json(success(result));
  };
}
