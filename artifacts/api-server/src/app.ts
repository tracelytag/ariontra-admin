import express, { type Express } from "express";
import cors from "cors";
import { pinoHttp } from "pino-http";
import cookieParser from "cookie-parser";
import router from './routes/index.js';
import { logger } from './lib/logger.js';
import { loadUser } from './middlewares/loadUser.js';
import { assertSessionSecret, corsOrigin, securityHeaders, rateLimit } from './lib/security.js';

// Phase S / S4: in production the server will not start without a real SESSION_SECRET.
assertSessionSecret();
import path from "path";
import fs from "fs";

const app: Express = express();

app.set("trust proxy", 1);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req: any) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res: any) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(
  cors({
    // Phase S: was `origin: true` (any website could call the API with the user's cookies).
    // Now only ALLOWED_ORIGINS and localhost; same-origin requests are unchanged.
    origin: corsOrigin,
    credentials: true,
  }),
);
app.use(securityHeaders); // security fix M4
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

app.use(cookieParser(process.env["SESSION_SECRET"] ?? "dev-insecure-secret"));
app.use(loadUser);

// Security fix M2: the public scan / check pages (no sign-in) write a row for every unknown code, so one address
// may call them at most 120 times a minute.
const publicScanLimit = rateLimit("scan", 120, 60 * 1000, "Too many scans from this network. Please wait a minute.");
app.use("/api/codes/public", publicScanLimit);
app.use("/api/codes/check", publicScanLimit);

app.use("/api", router);

// Serve static uploaded files under /api/uploads
const uploadDir = process.env.VERCEL
  ? "/tmp"
  : path.resolve(__dirname, "../uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}
// Security fix H2: uploaded files are never run as a web page (no scripts, shown in a locked-down box).
app.use("/api/uploads", (req, res, next) => {
  // PDFs are left to the browser's own PDF viewer (a sandbox would stop it from showing the label PDF).
  if (!/\.pdf$/i.test(req.path)) res.setHeader("Content-Security-Policy", "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
  res.setHeader("X-Content-Type-Options", "nosniff");
  next();
}, express.static(uploadDir));

export default app;
