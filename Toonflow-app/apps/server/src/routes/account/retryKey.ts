import { Router } from "express";
import { accountRequest, retryToonflowKey } from "@/utils/newApiAccount";

export default Router().post("/", accountRequest(retryToonflowKey));
