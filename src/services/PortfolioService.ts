import type { Asset, Portfolio } from "../types/portfolio.js";
import { PriceService } from "./PriceService.js";

interface HistoricalPoint {
  timestamp: string;
  priceUSD: number;
}

export class PortfolioService {
  private priceService = new PriceService();

  private readonly holdings: Record<string, Array<{ symbol: string; name: string; quantity: number; avgCostBasis: number }>> =
    {
      demo: [
        { symbol: "BTC", name: "Bitcoin", quantity: 0.65, avgCostBasis: 52000 },
        { symbol: "ETH", name: "Ethereum", quantity: 4.1, avgCostBasis: 2700 },
        { symbol: "SOL", name: "Solana", quantity: 28, avgCostBasis: 110 },
      ],
    };

  async getPortfolio(userId: string): Promise<Portfolio> {
    const positions = this.holdings[userId] ?? this.holdings.demo;

    const assets: Asset[] = await Promise.all(
      positions.map(async (pos) => {
        const price = await this.priceService.get(pos.symbol);
        const currentValue = price.priceUSD * pos.quantity;
        const costBasis = pos.avgCostBasis * pos.quantity;
        const pnlUSD = currentValue - costBasis;
        const pnlPercent = costBasis === 0 ? 0 : (pnlUSD / costBasis) * 100;

        return {
          symbol: pos.symbol,
          name: pos.name,
          quantity: pos.quantity,
          avgCostBasis: pos.avgCostBasis,
          currentPrice: price.priceUSD,
          currentValue,
          pnlUSD,
          pnlPercent,
          allocation: 0,
          lastUpdated: new Date(),
        };
      })
    );

    const totalValue = assets.reduce((sum, a) => sum + a.currentValue, 0);
    const totalCostBasis = assets.reduce((sum, a) => sum + a.avgCostBasis * a.quantity, 0);
    const totalPnlUSD = totalValue - totalCostBasis;
    const totalPnlPercent = totalCostBasis === 0 ? 0 : (totalPnlUSD / totalCostBasis) * 100;

    const normalizedAssets = assets.map((a) => ({
      ...a,
      allocation: totalValue === 0 ? 0 : (a.currentValue / totalValue) * 100,
    }));

    return {
      userId,
      totalValue,
      totalCostBasis,
      totalPnlUSD,
      totalPnlPercent,
      assets: normalizedAssets,
      lastSyncedAt: new Date(),
    };
  }

  async getPriceHistory(symbol: string, days: number): Promise<HistoricalPoint[]> {
    const sanitizedDays = Math.min(Math.max(days, 1), 90);
    const current = await this.priceService.get(symbol.toUpperCase());

    return Array.from({ length: sanitizedDays }).map((_, i) => {
      const drift = 1 + (Math.sin(i / 2.5) * 0.02 - 0.01);
      const priceUSD = Number((current.priceUSD * drift).toFixed(2));
      const date = new Date();
      date.setDate(date.getDate() - (sanitizedDays - i));
      return { timestamp: date.toISOString(), priceUSD };
    });
  }
}
