import cors from "cors";
import { env } from "../config/env";

export const corsMiddleware = cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    if (env.corsOrigins.includes(origin)) return callback(null, true);
    if (/^https?:\/\/(?:localhost|127\.0\.0\.1|api\.localhost|auth\.localhost)(?::\d+)?$/.test(origin)) {
      return callback(null, true);
    }
    callback(null, false);
  },
  credentials: true,
  allowedHeaders: ["Content-Type", "Authorization", "X-Active-Role", "X-Request-Id"],
});
