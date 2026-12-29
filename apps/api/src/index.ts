import "dotenv/config";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { isAllowedWebsiteOrigin } from "./admin-auth.js";
import { adminRouter } from "./routes/admin.js";
import { adminSessionRouter } from "./routes/admin-session.js";
import { reservationRouter } from "./routes/reservations.js";
import { readPhoto } from "./photo-storage.js";

const app = express();
const port = Number(process.env.PORT ?? process.env.API_PORT ?? 4000);
app.disable("x-powered-by");
app.use(helmet());
app.use(cors({ origin: (origin, callback) => callback(null, !origin || isAllowedWebsiteOrigin(origin)), credentials: true }));
app.use(express.json({ limit: "16kb" }));
app.get("/api/health", (_request, response) => response.json({ status: "ok", service: "siumi-rest-api" }));
app.get("/api/photos/:name", async (request, response) => {
  try {
    const photo = await readPhoto(request.params.name);
    if (!photo) { response.status(404).end(); return; }
    response.type(photo.contentType).set("Cache-Control", "public, max-age=86400").send(photo.data);
  } catch { response.status(503).end(); }
});
app.use("/api", reservationRouter);
app.use("/api/admin", adminSessionRouter);
app.use("/api/admin", adminRouter);
app.use((_request, response) => response.status(404).json({ error: "Endpoint not found." }));

const server = app.listen(port, () => console.log(`SIUMI REST API listening on port ${port}`));
export default server;
