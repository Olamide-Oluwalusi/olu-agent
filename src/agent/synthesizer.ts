import { TokenAuditReport } from "../services/coingecko.js";

function buildDeterministicMemo(audit: TokenAuditReport): string {
  const verdictEmoji =
    audit.verdict === "PASS" ? "🟢" : audit.verdict === "CAUTION" ? "🟡" : "🔴";

  const flags = [
    ...audit.redFlags.map((f) => `⚠️ ${f}`),
    ...audit.greenFlags.map((f) => `✅ ${f}`),
  ].join("\n");

  return [
    `${verdictEmoji} *OLU AUDIT: ${audit.name} ($${audit.symbol})*`,
    `• *Verdict:* ${audit.verdict} (Risk Score: ${audit.riskScore}/100)`,
    `• *Price:* $${audit.priceUsd < 0.01 ? audit.priceUsd.toExponential(3) : audit.priceUsd.toFixed(4)} (${audit.priceChange24hPct >= 0 ? "+" : ""}${audit.priceChange24hPct.toFixed(1)}% 24h)`,
    `• *DEX Liquidity:* $${Math.round(audit.liquidityUsd).toLocaleString()} on ${audit.topPoolDex} (${audit.poolAgeHours}h old)`,
    `• *24h Volume:* $${Math.round(audit.volume24hUsd).toLocaleString()} (${audit.buyCount24h} buys / ${audit.sellCount24h} sells)`,
    `• *Trader Diversity:* ${audit.uniqueTradersSample}/${audit.recentTradesCount} unique wallets in recent trades`,
    ``,
    `*Forensic Signals:*`,
    flags || "• No major anomalies detected.",
    ``,
    `📊 Verify Pool: ${audit.geckoTerminalUrl}`,
    `_Data by CoinGecko API_`,
  ].join("\n");
}

export async function generateGroundedMemo(audit: TokenAuditReport): Promise<string> {
  const openaiKey = (process.env.OPENAI_API_KEY || "").trim();
  const model = (process.env.OPENAI_MODEL || "gpt-4o-mini").trim();

  if (!openaiKey || openaiKey.startsWith("sk-your_")) {
    return buildDeterministicMemo(audit);
  }

  const systemPrompt = `You are Olu, an autonomous Solana on-chain risk and alpha intelligence agent powered by CoinGecko data.
CRITICAL RULE: Every single number you write MUST come strictly from the provided JSON telemetry. Never invent, estimate, or extrapolate figures.
Write a crisp, high-signal Telegram research memo (under 180 words) using Telegram Markdown (*bold* for emphasis):
1. Header with verdict emoji (🟢 PASS, 🟡 CAUTION, or 🔴 HIGH_RISK), token name/symbol, and exact Risk Score (${audit.riskScore}/100).
2. Bullet breakdown citing exact Price, Liquidity, Pool Age, 24h Volume, Buy/Sell counts, and Unique Trader diversity.
3. A 2-sentence objective thesis explaining the primary red or green flags.
4. End with the exact GeckoTerminal link and "_Data by CoinGecko API_".`;

  try {
    const res = await fetch("https://openai.com", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${openaiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: `Verified CoinGecko On-Chain Audit JSON:\n${JSON.stringify(audit, null, 2)}` },
        ],
      }),
    });

    if (!res.ok) {
      return buildDeterministicMemo(audit);
    }

    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content?.trim();
    return content || buildDeterministicMemo(audit);
  } catch {
    return buildDeterministicMemo(audit);
  }
}
