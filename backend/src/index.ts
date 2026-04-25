import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";

import authRoutes from "./routes/auth";
import productsRoutes from "./routes/products";
import analyzeRoutes from "./routes/analyze";

const app = express();
const PORT = process.env.PORT || 3001;

app.use(helmet());
app.use(cors({
  origin: (origin, callback) => {
    // Dashboard, extension ve direkt isteklere izin ver
    const allowed = [
      "http://localhost:3000",
      "http://localhost:3001",
    ];
    if (!origin || allowed.includes(origin) || origin.startsWith("chrome-extension://")) {
      callback(null, true);
    } else {
      callback(new Error("CORS: izin verilmeyen origin"));
    }
  },
  credentials: true,
}));
app.use(express.json({ limit: "1mb" }));

app.use(
  "/api",
  rateLimit({ windowMs: 15 * 60 * 1000, max: 100, message: { error: "Çok fazla istek, lütfen bekle" } })
);

app.use("/api/auth", authRoutes);
app.use("/api/products", productsRoutes);
app.use("/api/analyze", analyzeRoutes);

app.get("/api/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

app.listen(PORT, () => {
  console.log(`ZirveAnaliz API → http://localhost:${PORT}`);
});
