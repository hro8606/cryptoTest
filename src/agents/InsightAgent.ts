import Anthropic from "@anthropic-ai/sdk";
import type { MessageParam, Tool } from "@anthropic-ai/sdk/resources/messages";
import { PortfolioService } from "../services/PortfolioService.js";
import { PriceService } from "../services/PriceService.js";

interface InsightAgentConfig {
  model?: string;
}

export interface DailyInsight {
  summary: string;
  keyObservations: string[];
  riskFlags: string[];
  suggestions: string[];
  sentiment: "bullish" | "neutral" | "bearish";
  generatedAt: Date;
}

export class InsightAgent {
  private client: Anthropic;
  private portfolioService: PortfolioService;
  private priceService: PriceService;
  private model: string;

  constructor(config: InsightAgentConfig = {}) {
    this.client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
    this.portfolioService = new PortfolioService();
    this.priceService = new PriceService();
    this.model = config.model ?? "claude-sonnet-4-0";
  }

  async generateDailyInsight(userId: string): Promise<DailyInsight> {
    if (!process.env.ANTHROPIC_API_KEY) {
      throw new Error("ANTHROPIC_API_KEY is missing. Set it in .env to use AI insights.");
    }

    const tools = this.buildTools();
    const messages: MessageParam[] = [
      {
        role: "user",
        content: `Analyze the crypto portfolio for user ${userId}.
Use available tools to fetch holdings, historical context, and current market prices.
Return only valid JSON in this shape:
{
  "summary": "2-3 sentence overview",
  "keyObservations": ["..."],
  "riskFlags": ["..."],
  "suggestions": ["..."],
  "sentiment": "bullish|neutral|bearish"
}`,
      },
    ];

    while (true) {
      const response = await this.client.messages.create({
        model: this.model,
        max_tokens: 1800,
        tools,
        messages,
      });

      if (response.stop_reason === "end_turn") {
        const textBlock = response.content.find((b) => b.type === "text");
        if (!textBlock || textBlock.type !== "text") {
          throw new Error("No text response from model.");
        }
        const parsed = JSON.parse(textBlock.text) as Omit<DailyInsight, "generatedAt">;
        return { ...parsed, generatedAt: new Date() };
      }

      if (response.stop_reason === "tool_use") {
        const toolResults = await this.processToolCalls(response.content, userId);
        messages.push({ role: "assistant", content: response.content });
        messages.push({ role: "user", content: toolResults });
      }
    }
  }

  private async processToolCalls(
    content: Anthropic.Messages.ContentBlock[],
    userId: string
  ): Promise<Anthropic.Messages.ToolResultBlockParam[]> {
    const toolCalls = content.filter((b): b is Anthropic.Messages.ToolUseBlock => b.type === "tool_use");
    return Promise.all(
      toolCalls.map(async (block) => {
        try {
          const result = await this.executeTool(block.name, block.input as Record<string, unknown>, userId);
          return {
            type: "tool_result" as const,
            tool_use_id: block.id,
            content: JSON.stringify(result),
          };
        } catch (error) {
          return {
            type: "tool_result" as const,
            tool_use_id: block.id,
            content: `Error: ${(error as Error).message}`,
            is_error: true,
          };
        }
      })
    );
  }

  private async executeTool(name: string, input: Record<string, unknown>, userId: string): Promise<unknown> {
    switch (name) {
      case "get_portfolio":
        return this.portfolioService.getPortfolio(userId);
      case "get_price_history": {
        const { symbol, days } = input as { symbol: string; days: number };
        return this.portfolioService.getPriceHistory(symbol, days);
      }
      case "get_market_context": {
        const { symbols } = input as { symbols: string[] };
        const prices = await this.priceService.getMany(symbols);
        return Object.fromEntries(prices);
      }
      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  }

  private buildTools(): Tool[] {
    return [
      {
        name: "get_portfolio",
        description: "Fetch current portfolio state for the user.",
        input_schema: { type: "object", properties: {}, required: [] },
      },
      {
        name: "get_price_history",
        description: "Fetch recent historical prices for an asset.",
        input_schema: {
          type: "object",
          properties: {
            symbol: { type: "string", description: "Asset symbol, for example BTC or ETH." },
            days: { type: "number", description: "Number of days (1-90)." },
          },
          required: ["symbol", "days"],
        },
      },
      {
        name: "get_market_context",
        description: "Fetch latest market prices for a symbol list.",
        input_schema: {
          type: "object",
          properties: {
            symbols: { type: "array", items: { type: "string" } },
          },
          required: ["symbols"],
        },
      },
    ];
  }
}
