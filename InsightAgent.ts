// src/agents/InsightAgent.ts

import Anthropic from '@anthropic-ai/sdk';
import type { Portfolio } from '../types/portfolio.js';
import type { Tool, MessageParam } from '@anthropic-ai/sdk/resources/messages.js';
import { PortfolioService } from '../services/PortfolioService.js';
import { PriceService } from '../services/PriceService.js';

interface InsightAgentConfig {
  model?: string;
  maxTokens?: number;
}

export interface DailyInsight {
  summary: string;
  keyObservations: string[];
  riskFlags: string[];
  suggestions: string[];
  sentiment: 'bullish' | 'neutral' | 'bearish';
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
    this.model = config.model ?? 'claude-opus-4-5';
  }

  async generateDailyInsight(userId: string): Promise<DailyInsight> {
    const tools = this.buildTools();
    const messages: MessageParam[] = [
      {
        role: 'user',
        content: `You are analyzing the crypto portfolio for user ${userId}.
Use the available tools to fetch their current holdings, recent P&L, and market context.
Then generate a concise daily insight report in JSON format with this structure:
{
  "summary": "2-3 sentence natural language overview",
  "keyObservations": ["observation1", "observation2", ...],
  "riskFlags": ["flag1", ...],
  "suggestions": ["suggestion1", ...],
  "sentiment": "bullish|neutral|bearish"
}
Only return the JSON object, no markdown or extra text.`,
      },
    ];

    // Agentic loop — let the model call tools until it's ready to respond
    while (true) {
      const response = await this.client.messages.create({
        model: this.model,
        max_tokens: 2048,
        tools,
        messages,
      });

      if (response.stop_reason === 'end_turn') {
        const textBlock = response.content.find((b) => b.type === 'text');
        if (!textBlock || textBlock.type !== 'text') {
          throw new Error('No text response from agent');
        }
        const parsed = JSON.parse(textBlock.text) as Omit<DailyInsight, 'generatedAt'>;
        return { ...parsed, generatedAt: new Date() };
      }

      if (response.stop_reason === 'tool_use') {
        // Process all tool calls in this turn
        const toolResults = await this.processToolCalls(response.content, userId);

        messages.push({ role: 'assistant', content: response.content });
        messages.push({ role: 'user', content: toolResults });
      }
    }
  }

  private async processToolCalls(
    content: Anthropic.Messages.ContentBlock[],
    userId: string
  ): Promise<Anthropic.Messages.ToolResultBlockParam[]> {
    const toolUseBlocks = content.filter(
      (b): b is Anthropic.Messages.ToolUseBlock => b.type === 'tool_use'
    );

    return Promise.all(
      toolUseBlocks.map(async (block) => {
        try {
          const result = await this.executeTool(block.name, block.input as Record<string, unknown>, userId);
          return {
            type: 'tool_result' as const,
            tool_use_id: block.id,
            content: JSON.stringify(result),
          };
        } catch (err) {
          return {
            type: 'tool_result' as const,
            tool_use_id: block.id,
            content: `Error: ${(err as Error).message}`,
            is_error: true,
          };
        }
      })
    );
  }

  private async executeTool(
    name: string,
    input: Record<string, unknown>,
    userId: string
  ): Promise<unknown> {
    switch (name) {
      case 'get_portfolio':
        return this.portfolioService.getPortfolio(userId);

      case 'get_price_history': {
        const { symbol, days } = input as { symbol: string; days: number };
        return this.portfolioService.getPriceHistory(symbol, days);
      }

      case 'get_market_context': {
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
        name: 'get_portfolio',
        description: 'Fetch the user\'s current portfolio including all assets, quantities, cost basis, current values, and P&L.',
        input_schema: {
          type: 'object' as const,
          properties: {},
          required: [],
        },
      },
      {
        name: 'get_price_history',
        description: 'Get historical price data for a specific asset over the last N days.',
        input_schema: {
          type: 'object' as const,
          properties: {
            symbol: { type: 'string', description: 'Asset symbol e.g. BTC, ETH, SOL' },
            days: { type: 'number', description: 'Number of days of history to retrieve (1-90)' },
          },
          required: ['symbol', 'days'],
        },
      },
      {
        name: 'get_market_context',
        description: 'Get current prices and 24h change for a list of assets to understand market context.',
        input_schema: {
          type: 'object' as const,
          properties: {
            symbols: {
              type: 'array',
              items: { type: 'string' },
              description: 'List of asset symbols to fetch context for',
            },
          },
          required: ['symbols'],
        },
      },
    ];
  }
}
