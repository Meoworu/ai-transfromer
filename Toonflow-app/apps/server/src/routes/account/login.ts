import { Router } from "express";
import { z } from "zod";
import { accountRequest, emailInput, loginAccount } from "@/utils/newApiAccount";

const input = z.strictObject({ email: emailInput(), password: z.string().min(1).max(4096) });

export default Router().post("/", accountRequest((req, res) => {
  const { email, password } = input.parse(req.body);
  return loginAccount(email, password, req, res);
}));
