# 🪙 CryptoFolio AI

> **An intelligent crypto portfolio tracker with real-time market analysis, AI-powered insights, and risk assessment — built with TypeScript.**

![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-20.x-339933?style=flat-square&logo=node.js&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-yellow?style=flat-square)
![Status](https://img.shields.io/badge/Status-Active-brightgreen?style=flat-square)

---

## 🧠 What It Does

CryptoFolio AI goes beyond simple portfolio tracking. It combines real-time price feeds with an AI agent that analyzes your holdings, evaluates market conditions, and generates natural-language reports on your portfolio health.

**Key capabilities:**

- 📊 **Real-time portfolio valuation** across multiple wallets and exchanges
- 🤖 **AI-generated insights** — daily summaries, risk flags, and rebalancing suggestions
- 📈 **Technical signal aggregation** — RSI, MACD, moving averages per asset
- 🔔 **Smart alerts** — price targets, volatility spikes, whale movement detection
- 🧾 **Tax-ready P&L reports** — FIFO/LIFO cost basis calculations
- 🔐 **Non-custodial** — your keys stay yours; only read-only API access required

---

## 🏗️ Architecture

```
cryptofolio-ai/
├── src/
│   ├── api/                  # REST API layer (Express + Zod validation)
│   │   ├── routes/
│   │   │   ├── portfolio.ts
│   │   │   ├── insights.ts
│   │   │   └── alerts.ts
│   │   └── middleware/
│   │       ├── auth.ts
│   │       └── rateLimit.ts
│   │
│   ├── services/             # Core business logic
│   │   ├── PriceService.ts       # Multi-source price aggregation (CoinGecko, Binance WS)
│   │   ├── PortfolioService.ts   # Holdings calculation & valuation
│   │   ├── TaxService.ts         # P&L tracking, FIFO/LIFO engine
│   │   └── AlertService.ts       # Condition-based notification engine
│   │
│   ├── agents/               # AI layer
│   │   ├── InsightAgent.ts       # LLM-powered portfolio analyst
│   │   ├── RiskAgent.ts          # Volatility & correlation risk model
│   │   └── prompts/
│   │       ├── dailySummary.ts
│   │       └── riskReport.ts
│   │
│   ├── utils/
│   │   ├── websocket.ts          # Binance / Coinbase WS client
│   │   ├── cache.ts              # Redis-backed price cache
│   │   └── formatter.ts
│   │
│   └── types/
│       ├── portfolio.ts
│       ├── market.ts
│       └── agent.ts
│
├── tests/
│   ├── unit/
│   └── integration/
│
├── docs/
│   ├── API.md
│   └── ARCHITECTURE.md
│
└── .github/
    └── workflows/
        ├── ci.yml
        └── release.yml
```

---

## ⚡ Quick Start

### Prerequisites

- Node.js `>= 20.x`
- Redis `>= 7.x` (for price caching)
- An LLM API key (OpenAI, Anthropic, or Ollama for local)

### Installation

```bash
git clone https://github.com/yourusername/cryptofolio-ai.git
cd cryptofolio-ai
npm install
cp .env.example .env
```

### Configure `.env`

```env
# Market Data
COINGECKO_API_KEY=your_key_here
BINANCE_WS_URL=wss://stream.binance.com:9443

# AI Provider (choose one)
OPENAI_API_KEY=
ANTHROPIC_API_KEY=

# Infrastructure
REDIS_URL=redis://localhost:6379
PORT=3000

# Optional: Exchange integrations (read-only keys only)
BINANCE_API_KEY=
COINBASE_API_KEY=
```

### Run

```bash
# Development
npm run dev

# Production
npm run build && npm start

# With Docker
docker compose up
```

---

## 🤖 AI Insight Engine

The `InsightAgent` uses tool-calling to autonomously fetch portfolio data and generate a contextualized report:

```typescript
// src/agents/InsightAgent.ts

const agent = new InsightAgent({
  provider: 'anthropic',
  model: 'claude-opus-4',
  tools: [fetchPortfolio, getPriceHistory, getMarketSentiment],
});

const report = await agent.generateDailyInsight(userId);
// → "Your BTC allocation has grown to 67% of portfolio (↑8% this week).
//    Given current elevated funding rates on perpetuals, consider taking
//    partial profits above $95k. ETH/BTC ratio is at a 6-month low — 
//    historically a rotation signal..."
```

The agent chains multiple tool calls before synthesizing its response — it doesn't just wrap a prompt, it reasons over live data.

---

## 📡 Real-Time Price Feeds

Price aggregation uses a **multi-source fan-out** pattern for accuracy and redundancy:

```typescript
// Primary: WebSocket streams for low-latency updates
// Fallback: REST polling with exponential backoff
// Cache: Redis TTL-based with stale-while-revalidate

const price = await PriceService.get('BTC', {
  sources: ['binance', 'coinbase', 'coingecko'],
  strategy: 'median',   // eliminates outliers from single-exchange anomalies
  maxAge: 5_000,        // ms
});
```

---

## 🧮 P&L & Tax Engine

Supports multiple cost-basis accounting methods:

| Method | Description | Use Case |
|--------|-------------|----------|
| **FIFO** | First In, First Out | Default; common in most jurisdictions |
| **LIFO** | Last In, First Out | Tax optimization in certain regions |
| **HIFO** | Highest In, First Out | Minimizes taxable gains |
| **ACB** | Adjusted Cost Base | Canada, Australia |

```typescript
const report = await TaxService.generateReport(userId, {
  year: 2025,
  method: 'FIFO',
  format: 'csv', // or 'json'
});
```

---

## 🔔 Alert System

Alerts are defined as composable conditions evaluated on each price tick:

```typescript
await AlertService.create({
  userId,
  asset: 'ETH',
  conditions: [
    { type: 'price_above', value: 4500 },
    { type: 'rsi_overbought', period: 14, threshold: 75 },
  ],
  operator: 'AND',
  channels: ['email', 'webhook'],
});
```

---

## 🧪 Testing

```bash
npm test                  # unit tests
npm run test:integration  # integration tests (requires Redis)
npm run test:coverage     # coverage report
```

Test coverage targets: **>85%** on services and agents.

---

## 📊 API Reference

Full documentation in [`docs/API.md`](./docs/API.md). Key endpoints:

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/portfolio/:userId` | Current holdings & valuation |
| `GET` | `/portfolio/:userId/history` | Historical snapshots |
| `POST` | `/portfolio/:userId/sync` | Trigger exchange sync |
| `GET` | `/insights/:userId/daily` | AI-generated daily report |
| `GET` | `/insights/:userId/risk` | Risk assessment report |
| `POST` | `/alerts` | Create alert rule |
| `GET` | `/tax/:userId/report` | Export P&L report |

---

## 🛠️ Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| Runtime | Node.js 20 + TypeScript 5 | Type-safe backend |
| Framework | Express.js | REST API |
| Validation | Zod | Schema validation & type inference |
| AI | Anthropic / OpenAI SDK | LLM-powered agents |
| Cache | Redis | Price caching, rate limiting |
| Testing | Vitest | Unit & integration tests |
| Linting | ESLint + Prettier | Code quality |
| CI/CD | GitHub Actions | Automated test & deploy |

---

## 🗺️ Roadmap

- [ ] **v1.1** — On-chain wallet tracking (EVM, Solana)
- [ ] **v1.2** — DeFi position support (Uniswap LP, Aave, Compound)
- [ ] **v1.3** — Multi-user support with auth (Clerk / JWT)
- [ ] **v2.0** — Autonomous rebalancing agent with trade execution

---

## 🤝 Contributing

Contributions are welcome. Please open an issue first to discuss major changes.

```bash
git checkout -b feature/your-feature
npm test  # must pass
git commit -m "feat: your feature description"
```

This project follows [Conventional Commits](https://www.conventionalcommits.org/).

---

## 📄 License

MIT © [Hrayr Buduryan](https://github.com/yourusername)
