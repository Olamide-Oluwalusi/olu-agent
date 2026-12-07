# Olu — Autonomous Solana Pool & Rug Intelligence Agent

> **24/7 on-chain DEX scouting, wash-trading forensics, and grounded due-diligence memos powered by CoinGecko API.**

**Olu** is an autonomous AI research and risk-monitoring agent built for Solana that continuously scans DEX pools, computes deterministic risk scores, and delivers verified research memos via Telegram and Solana Actions (Blinks).

---

## Key Features

- **Autonomous Megafilter Scout (`24/7 Loop`):** Polls CoinGecko's on-chain Megafilter endpoint to discover trending Solana pools and broadcast alerts.
- **Deterministic Wash-Trading & Liquidity Forensics:** Evaluates pool reserve depth (`reserve_in_usd`), age, buy/sell imbalance, and trader diversity to flag artificial volume or thin liquidity.
- **Grounded AI Synthesis (Zero Hallucinations):** Combines deterministic CoinGecko telemetry with OpenAI (`gpt-4o-mini`) to generate concise, source-linked memos.
- **Interactive Telegram Bot & Solana Action (Blink):** Supports `/audit <MINT>`, `/scout`, and raw Solana address lookups, plus `/api/blink/:mint` for instant risk metadata.

---

## CoinGecko & Solana Integration

- **CoinGecko API (`src/services/coingecko.ts`):** Powers autonomous new-pool discovery (`/onchain/pools/megafilter`), token/pool fundamentals (`/onchain/networks/solana/tokens/{mint}`), and recent trade diversity sampling (`/onchain/networks/solana/pools/{pool}/trades`). *Market and on-chain DEX data provided by [CoinGecko](https://coingecko.com).*
- **Solana Ecosystem (`src/services/coingecko.ts`, `src/agent/telegram.ts`, `src/server.ts`):** Audits SPL tokens and Raydium/Orca/Meteora pools on Solana, auto-detects 32–44 character Base58 mint addresses in Telegram, and serves CORS-enabled Solana Action endpoints (`/api/blink/:mint`).

---

## Quickstart & Local Setup

### Prerequisites
- **Node.js 20+** (Tested on Node.js 24)
- **CoinGecko Analyst/Pro API Key**
- **Telegram Bot Token** from `@BotFather`
- *(Optional)* **OpenAI API Key** (`gpt-4o-mini`)

### 1. Clone & Install
```bash
git clone https://github.com/Olamide-Oluwalusi/olu-agent
cd olu-agent
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and fill in your credentials:
```bash
cp .env.example .env
```
```env
PORT=3001
COINGECKO_API_KEY=your_coingecko_analyst_api_key_here
COINGECKO_BASE_URL=https://coingecko.com
OPENAI_API_KEY=sk-your_openai_api_key_here
OPENAI_MODEL=gpt-4o-mini
TELEGRAM_BOT_TOKEN=your_telegram_botfather_token
TELEGRAM_ALERT_CHAT_ID=your_numeric_telegram_chat_id
SCOUT_INTERVAL_MINUTES=15
```

### 3. Run the Agent
```bash
npm run dev
```
- Open `http://localhost:3001` for the live autonomous scout feed.
- Message your Telegram bot with `/scout` or `/audit DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263`.


## Try It Live on Telegram

Test **Olu** immediately without installing anything:

1. Open the live bot on Telegram: **[t.me/<YOUR_BOT_USERNAME>](https://t.me/olu_agent_bot)**
2. Press **Start** (`/start`)
3. Send any of these commands:
   - **`/scout`** — Triggers a live scan of trending Solana DEX pools via CoinGecko's Megafilter.
   - **`/audit DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263`** — Runs a forensic liquidity & wash-trading audit on BONK.
   - **Paste any Solana token mint address directly** (e.g., `JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN`) to get an instant risk score and GeckoTerminal pool link.

*(Note: Keep the Render web service warm by visiting the live dashboard URL once if the free tier has been idle).*
