import { Router } from "express";
import { accountRequest, readAccount } from "@/utils/newApiAccount";

export default Router().get("/", accountRequest(readAccount));
