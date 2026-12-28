import path from "path";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import authRoutes from "./routes/authRoutes";
import internRoutes from "./routes/internRoutes";
import cohortRoutes from "./routes/cohortRoutes";
import taskRoutes from "./routes/taskRoutes";
import myTaskRoutes from "./routes/myTaskRoutes";
import reviewRoutes from "./routes/reviewRoutes";
import certificateRoutes from "./routes/certificateRoutes";
import verifyRoutes from "./routes/verifyRoutes";
import auditRoutes from "./routes/auditRoutes";
import { apiLimiter } from "./middleware/rateLimit";
import { errorHandler, notFound } from "./middleware/errorHandler";

const app = express();

// behind a proxy (for example when deployed) the real address of the visitor
// comes from the proxy. Set TRUST_PROXY=1 there, or every visitor would share
// one rate limit.
if (process.env.TRUST_PROXY)
  app.set("trust proxy", Number(process.env.TRUST_PROXY));

// when the server also serves the built react app (the live deployment),
// CLIENT_DIST is the folder of that build
const clientDist = process.env.CLIENT_DIST;

// an api only sends json, so the browser is told not to load anything from it.
// With the client, pages may load files from our own address only.
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: clientDist
        ? {
            defaultSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'", "https:"],
            frameAncestors: ["'none'"],
          }
        : { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
    },
    crossOriginResourcePolicy: { policy: "same-site" },
    referrerPolicy: { policy: "no-referrer" },
  }),
);

// only our own client may call the api from a browser
const allowedOrigin = () => process.env.CLIENT_URL || "http://localhost:5173";
app.use(
  cors({
    origin: (origin, callback) =>
      callback(null, !origin || origin === allowedOrigin()),
  }),
);

app.use(express.json({ limit: "100kb" }));

// answers can hold personal data, so they must not be kept by a browser
app.use("/api", (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});
app.use("/api", apiLimiter);

app.use("/api/auth", authRoutes);
app.use("/api/interns", internRoutes);
app.use("/api/cohorts", cohortRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/my-tasks", myTaskRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/certificates", certificateRoutes);
app.use("/api/verify", verifyRoutes);
app.use("/api/audit", auditRoutes);
// just to check the server is working
app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

// the react app: real files first, every other page address gets index.html
if (clientDist) {
  app.use(express.static(clientDist));
  app.use((req, res, next) => {
    if (!["GET", "HEAD"].includes(req.method) || req.path.startsWith("/api")) return next();
    res.sendFile(path.resolve(clientDist, "index.html"));
  });
}

// these two must stay last
app.use(notFound);
app.use(errorHandler);

export default app;
