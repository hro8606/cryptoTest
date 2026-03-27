// src/types/portfolio.ts

export interface Asset {
  symbol: string;
  name: string;
  quantity: number;
  avgCostBasis: number;
  currentPrice: number;
  currentValue: number;
  pnlUSD: number;
  pnlPercent: number;
  allocation: number; // % of total portfolio
  lastUpdated: Date;
}

export interface Portfolio {
  userId: string;
  totalValue: number;
  totalCostBasis: number;
  totalPnlUSD: number;
  totalPnlPercent: number;
  assets: Asset[];
  lastSyncedAt: Date;
}

export type CostBasisMethod = 'FIFO' | 'LIFO' | 'HIFO' | 'ACB';

export interface TaxEvent {
  date: Date;
  asset: string;
  quantitySold: number;
  proceeds: number;
  costBasis: number;
  gainLoss: number;
  isLongTerm: boolean; // held > 1 year
}

export interface AlertCondition {
  type:
    | 'price_above'
    | 'price_below'
    | 'rsi_overbought'
    | 'rsi_oversold'
    | 'pnl_percent_change'
    | 'volume_spike';
  value: number;
  period?: number; // for RSI etc.
  threshold?: number;
}

export interface AlertRule {
  id: string;
  userId: string;
  asset: string;
  conditions: AlertCondition[];
  operator: 'AND' | 'OR';
  channels: Array<'email' | 'webhook' | 'telegram'>;
  webhookUrl?: string;
  createdAt: Date;
  lastTriggeredAt?: Date;
}
