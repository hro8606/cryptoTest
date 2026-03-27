import { createClient } from "redis";

type PriceSource = "binance" | "coinbase" | "coingecko";
type AggregationStrategy = "median" | "mean" | "primary";

interface PriceOptions {
  sources?: PriceSource[];
  strategy?: AggregationStrategy;
  maxAge?: number;
}

export interface PriceResult {
  symbol: string;
  priceUSD: number;
  source: PriceSource | "aggregated";
  timestamp: Date;
  confidence: "high" | "medium" | "low";
}

export class PriceService {
  private redis = process.env.REDIS_URL
    ? createClient({ url: process.env.REDIS_URL })
    : createClient();
  private redisReady = false;
  private readonly CACHE_PREFIX = "price:";
  private readonly DEFAULT_TTL = 5;

  async get(symbol: string, options: PriceOptions = {}): Promise<PriceResult> {
    const {
      sources = ["binance", "coinbase", "coingecko"],
      strategy = "median",
      maxAge = 5_000,
    } = options;

    const cached = await this.getFromCache(symbol, maxAge);
    if (cached) return cached;

    const results = await Promise.allSettled(
      sources.map((source) => this.fetchFromSource(symbol, source))
    );

    const prices = results
      .filter((r): r is PromiseFulfilledResult<number> => r.status === "fulfilled")
      .map((r) => r.value);

    if (prices.length === 0) {
      throw new Error(`Failed to fetch price for ${symbol} from all sources`);
    }

    const aggregatedPrice = this.aggregate(prices, strategy);
    const confidence = prices.length >= 2 ? "high" : prices.length === 1 ? "medium" : "low";

    const result: PriceResult = {
      symbol,
      priceUSD: aggregatedPrice,
      source: prices.length > 1 ? "aggregated" : sources[0],
      timestamp: new Date(),
      confidence,
    };

    await this.setCache(symbol, result);
    return result;
  }

  async getMany(symbols: string[], options?: PriceOptions): Promise<Map<string, PriceResult>> {
    const results = await Promise.all(symbols.map((s) => this.get(s, options)));
    return new Map(results.map((r) => [r.symbol, r]));
  }

  private aggregate(prices: number[], strategy: AggregationStrategy): number {
    if (prices.length === 1) return prices[0];

    switch (strategy) {
      case "median": {
        const sorted = [...prices].sort((a, b) => a - b);
        const mid = Math.floor(sorted.length / 2);
        return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
      }
      case "mean":
        return prices.reduce((a, b) => a + b, 0) / prices.length;
      case "primary":
        return prices[0];
    }
  }

  private async fetchFromSource(symbol: string, source: PriceSource): Promise<number> {
    const adapters: Record<PriceSource, () => Promise<number>> = {
      binance: () => this.fetchBinance(symbol),
      coinbase: () => this.fetchCoinbase(symbol),
      coingecko: () => this.fetchCoinGecko(symbol),
    };
    return adapters[source]();
  }

  private async fetchBinance(symbol: string): Promise<number> {
    const pair = `${symbol}USDT`;
    const res = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${pair}`);
    if (!res.ok) throw new Error(`Binance failed for ${symbol}: ${res.status}`);
    const data = (await res.json()) as { price: string };
    return parseFloat(data.price);
  }

  private async fetchCoinbase(symbol: string): Promise<number> {
    const res = await fetch(`https://api.coinbase.com/v2/prices/${symbol}-USD/spot`);
    if (!res.ok) throw new Error(`Coinbase failed for ${symbol}: ${res.status}`);
    const data = (await res.json()) as { data: { amount: string } };
    return parseFloat(data.data.amount);
  }

  private async fetchCoinGecko(symbol: string): Promise<number> {
    const ids: Record<string, string> = { BTC: "bitcoin", ETH: "ethereum", SOL: "solana" };
    const id = ids[symbol] ?? symbol.toLowerCase();
    const res = await fetch(
      `https://api.coingecko.com/api/v3/simple/price?ids=${id}&vs_currencies=usd`,
      { headers: { "x-cg-demo-api-key": process.env.COINGECKO_API_KEY ?? "" } }
    );
    if (!res.ok) throw new Error(`CoinGecko failed for ${symbol}: ${res.status}`);
    const data = (await res.json()) as Record<string, { usd: number }>;
    const price = data[id]?.usd;
    if (!price) throw new Error(`CoinGecko missing USD price for ${id}`);
    return price;
  }

  private async ensureRedisConnected(): Promise<boolean> {
    if (this.redisReady) return true;
    try {
      await this.redis.connect();
      this.redisReady = true;
      return true;
    } catch {
      return false;
    }
  }

  private async getFromCache(symbol: string, maxAge: number): Promise<PriceResult | null> {
    try {
      if (!(await this.ensureRedisConnected())) return null;
      const raw = await this.redis.get(`${this.CACHE_PREFIX}${symbol}`);
      if (!raw) return null;
      const result = JSON.parse(raw) as PriceResult;
      const age = Date.now() - new Date(result.timestamp).getTime();
      return age <= maxAge ? result : null;
    } catch {
      return null;
    }
  }

  private async setCache(symbol: string, result: PriceResult): Promise<void> {
    try {
      if (!(await this.ensureRedisConnected())) return;
      await this.redis.setEx(`${this.CACHE_PREFIX}${symbol}`, this.DEFAULT_TTL, JSON.stringify(result));
    } catch {
      // Cache is best-effort only.
    }
  }
}
