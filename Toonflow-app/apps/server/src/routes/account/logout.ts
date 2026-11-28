import { Router } from "express";
import { accountRequest, logoutAccount } from "@/utils/newApiAccount";

export default Router().post("/", accountRequest(logoutAccount));
