import { Router } from "express";
import { z } from "zod";
import { accountRequest, emailInput, registerAccount } from "@/utils/newApiAccount";

const input = z.strictObject({
  email: emailInput(),
  password: z.string().min(8).max(256).refine(password => [...password].length >= 8 && [...password].length <= 128, "密码应为 8–128 位"),
  code: z.string().trim().length(6).optional(),
});

export default Router().post("/", accountRequest(req => {
  const { email, password, code } = input.parse(req.body);
  return registerAccount(email, password, code ?? "");
}));
