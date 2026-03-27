import express from "express";
import { config } from "dotenv";
import { InsightAgent } from "./agents/InsightAgent.js";
import { PortfolioService } from "./services/PortfolioService.js";
import { PriceService } from "./services/PriceService.js";

config();

const app = express();
app.use(express.json());

const port = Number(process.env.PORT ?? 3000);
const portfolioService = new PortfolioService();
const priceService = new PriceService();
const insightAgent = new InsightAgent();

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "cryptofolio-ai", timestamp: new Date().toISOString() });
});

app.get("/portfolio/:userId", async (req, res) => {
  try {
    const data = await portfolioService.getPortfolio(req.params.userId);
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

app.get("/prices", async (req, res) => {
  try {
    const rawSymbols = String(req.query.symbols ?? "BTC,ETH,SOL");
    const symbols = rawSymbols
      .split(",")
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);
    const prices = await priceService.getMany(symbols);
    res.json(Object.fromEntries(prices));
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

app.get("/insights/:userId/daily", async (req, res) => {
  try {
    const insight = await insightAgent.generateDailyInsight(req.params.userId);
    res.json(insight);
  } catch (error) {
    res.status(500).json({ error: (error as Error).message });
  }
});

app.listen(port, () => {
  console.log(`CryptoFolio API running on http://localhost:${port}`);
});
