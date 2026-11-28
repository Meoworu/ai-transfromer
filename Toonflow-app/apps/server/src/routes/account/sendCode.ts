import { Router } from "express";
import { z } from "zod";
import { accountRequest, emailInput, sendEmailCode } from "@/utils/newApiAccount";

const input = z.strictObject({ email: emailInput() });

export default Router().post("/", accountRequest(req => sendEmailCode(input.parse(req.body).email)));
