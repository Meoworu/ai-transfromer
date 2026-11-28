import { Router } from "express";
import { z } from "zod";
import { accountRequest, verifyAccount } from "@/utils/newApiAccount";

const input = z.strictObject({ code: z.string().trim().min(1).max(64) });

export default Router().post("/", accountRequest((req, res) => verifyAccount(input.parse(req.body).code, req, res)));
