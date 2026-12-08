import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import mongoose from "mongoose";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import bcrypt from "bcryptjs";
import { User } from "./models.js";
import { fail } from "./middleware.js";
import authRoutes from "./routes/auth.js";
import userRoutes from "./routes/users.js";
import attendanceRoutes from "./routes/attendance.js";
import settingsRoutes from "./routes/settings.js";
import announcementRoutes from "./routes/announcements.js";
import dataRoutes from "./routes/data.js";
import pushRoutes from "./routes/push.js";

const {
  PORT = 5000,
  MONGO_URI,
  JWT_SECRET,
  ADMIN_SCHOOL_ID,
  ADMIN_PASSWORD,
  NODE_ENV,
} = process.env;
if (!MONGO_URI || !JWT_SECRET)
  throw new Error(
    "Set MONGO_URI and JWT_SECRET (in .env or your host settings).",
  );
const isProd = NODE_ENV === "production";
const dist = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../client/dist",
);

const app = express();
app.set("trust proxy", 1); // Render and most hosts sit behind a proxy
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        objectSrc: ["'none'"],
        connectSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com"],
        imgSrc: ["'self'", "data:", "blob:"],
        mediaSrc: ["'self'", "blob:"],
        upgradeInsecureRequests: isProd ? [] : null,
      },
    },
  }),
);
app.use("/api/data", express.json({ limit: "25mb" })); // imports can be large
app.use(express.json({ limit: "3mb" }));
app.use(cookieParser());

app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/announcements", announcementRoutes);
app.use("/api/data", dataRoutes);
app.use("/api/push", pushRoutes);
app.use("/api", (_req, res) => fail(res, 404, "Not found."));

// One URL: the API and the built React app share the same origin
if (isProd) {
  app.get("/sw.js", (_req, res, next) => {
    res.set("Cache-Control", "no-cache");
    next();
  });
  app.use(express.static(dist, { index: false, maxAge: "1h" }));
  app.use((req, res, next) =>
    req.method === "GET" ? res.sendFile(path.join(dist, "index.html")) : next(),
  );
}
app.use((err, _req, res, _next) => {
  console.error(err);
  fail(res, 500, "Something went wrong.");
});

await mongoose.connect(MONGO_URI);
if (
  ADMIN_SCHOOL_ID &&
  ADMIN_PASSWORD &&
  !(await User.exists({ role: "admin" }))
) {
  await User.create({
    schoolId: ADMIN_SCHOOL_ID,
    fullName: "Administrator",
    role: "admin",
    status: "verified",
    password: await bcrypt.hash(ADMIN_PASSWORD, 12),
  });
  console.log(`Seeded admin "${ADMIN_SCHOOL_ID}"`);
}
app.listen(PORT, "0.0.0.0", () =>
  console.log(
    `CampusCheck on :${PORT} (${isProd ? "production" : "development"})`,
  ),
);
