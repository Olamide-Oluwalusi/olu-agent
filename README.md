![Olu — Autonomous Solana Pool & Rug Intelligence.](./screenshots/banner.png)

# Olu — Autonomous Solana Pool & Rug Intelligence Agent

> **24/7 on-chain DEX scouting, wash-trading forensics, and grounded due-diligence memos powered by CoinGecko API.**

**Olu** (Yoruba for *"Chief"*) is an autonomous AI research and risk-monitoring agent built for Solana. It continuously scans DEX pools via CoinGecko's on-chain Megafilter, computes deterministic risk and wash-trading scores, and delivers grounded due-diligence memos via Telegram, a live web monitor, and Solana Actions (Blinks).

- **Live Web Scout Feed & API:** [https://olu-agent.onrender.com](https://olu-agent.onrender.com)
- **Live Telegram Bot:** [t.me/<YOUR_BOT_USERNAME>](https://t.me<YOUR_BOT_USERNAME>) *(replace `<YOUR_BOT_USERNAME>` with your bot handle)*

---

## Try It Live (Zero Setup)

1. **Test on Telegram:** Open **[t.me/<YOUR_BOT_USERNAME>](https://t.me<YOUR_BOT_USERNAME>)**, press **Start**, and send:
   - **`/scout`** — Triggers an immediate live scan of active Solana pools via CoinGecko Megafilter.
   - **`/audit DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263`** — Runs a full forensic liquidity & wash-trading audit on BONK.
   - **Paste any Solana token mint address directly** (e.g., `JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN`) to get an instant risk verdict and GeckoTerminal verification link.
2. **Inspect the Live Web Feed & Solana Blink Endpoint:**
   - **Live Autonomous Scout Feed:** `https://olu-agent.onrender.com`
   - **JSON Feed API:** `https://onrender.com`
   - **On-Demand Audit API:** `https://onrender.com`
   - **Solana Action / Blink Metadata:** `https://onrender.com`

---

## Screenshots

- ![Olu Live Autonomous Scout Dashboard](./screenshots/dashboard.png)
- ![Olu Telegram Bot Forensic Audit](./screenshots/telegram-audit.png)

*(Save your `banner.png` plus 2 screenshots inside `./screenshots/` before pushing!)*

---

## Key Features

- **Autonomous 24/7 Megafilter Scout:** Continuously polls CoinGecko's on-chain Megafilter endpoint (`reserve_in_usd_min=15000`, `h24_volume_usd_min=25000`) to detect newly active Solana DEX pools.
- **Deterministic Wash-Trading & Liquidity Forensics:** Computes a hard `0–100` risk score using DEX pool reserve depth, pool age, abnormal volume-to-liquidity ratios, buy/sell imbalance, and unique wallet diversity across recent trades.
- **Grounded AI Synthesis (Zero Hallucinations):** Synthesizes verified CoinGecko telemetry via LLM (with an instant deterministic fallback during high API load) so every single number is factual and traceable to a live GeckoTerminal pool link.
- **Telegram Bot + Solana Actions (Blinks):** Works interactively in Telegram (`/scout`, `/audit <MINT>`, or raw address paste) and exposes CORS-enabled Solana Blink metadata (`/api/blink/:mint`).

---

## How CoinGecko API is Used

CoinGecko API powers every stage of Olu's autonomous discovery and forensic pipeline (`src/services/coingecko.ts`):

1. **Autonomous New-Pool Discovery (`/onchain/pools/megafilter`):**
   - Filters Solana DEX pools by liquidity depth and 24-hour volume to surface active markets automatically.
2. **Token & Pool Fundamentals (`/onchain/networks/solana/tokens/{mint}?include=top_pools`):**
   - Extracts verified USD price, 24h price change, top DEX pool reserve (`reserve_in_usd`), pool creation age, and 24h buy/sell transaction counts.
3. **Recent Trade Diversity & Wash-Trading Forensics (`/onchain/networks/solana/pools/{pool}/trades`):**
   - Samples up to 300 recent on-chain swaps (`tx_from_address`) to calculate unique trader diversity and flag low-diversity wash-trading loops.

*Market and on-chain DEX data provided by [CoinGecko](https://coingecko.com).*

---

## How Solana is Used

- **Solana DEX & SPL Token Forensics (`src/services/coingecko.ts`, `src/agent/telegram.ts`):** Audits Raydium, Orca, Meteora, and PumpSwap liquidity pools and validates 32–44 character Base58 Solana mint addresses submitted by users.
- **Solana Actions / Blinks Endpoint (`src/server.ts`):** Serves `/api/blink/:mint` returning live risk scores, liquidity metrics, and direct pool inspection links for Solana wallets and X clients.

---

## Quickstart & Local Setup

### Prerequisites
- **Node.js 20+** (Tested on Node.js 24)
- **CoinGecko Analyst/Pro API Key**
- **Telegram Bot Token** from `@BotFather`
- *(Optional)* **Gemini / OpenAI API Key** for AI-written intelligence theses

### 1. Clone & Install
```bash
git clone https://github.com
cd olu-agent
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and add your keys (**never commit `.env`**):
```bash
cp .env.example .env
```
```env
PORT=3001
COINGECKO_API_KEY=your_coingecko_analyst_api_key_here
COINGECKO_BASE_URL=https://coingecko.com
OPENAI_API_KEY=your_gemini_or_openai_api_key_here
TELEGRAM_BOT_TOKEN=your_telegram_botfather_token
TELEGRAM_ALERT_CHAT_ID=your_numeric_telegram_chat_id
SCOUT_INTERVAL_MINUTES=15
```

### 3. Run Locally
```bash
npm run dev
```
*(Remember to stop any local bot process once deployed on Render so only one polling instance uses `TELEGRAM_BOT_TOKEN`).*
