import { Router } from "express";
import { accountConfig, accountRequest } from "@/utils/newApiAccount";

export default Router().get("/", accountRequest(accountConfig));
