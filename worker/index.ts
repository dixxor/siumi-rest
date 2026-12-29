import { httpServerHandler } from "cloudflare:node";
import server from "../apps/api/src/index";

export default httpServerHandler(server);
