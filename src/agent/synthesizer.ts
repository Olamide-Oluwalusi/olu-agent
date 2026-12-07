import { TokenAuditReport } from "../services/coingecko.js";

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function buildDeterministicMemo(audit: TokenAuditReport): string {
  const verdictEmoji =
    audit.verdict === "PASS" ? "🟢" : audit.verdict === "CAUTION" ? "🟡" : "🔴";

  const flags = [
    ...audit.redFlags.map((f) => `⚠️ ${escapeHtml(f)}`),
    ...audit.greenFlags.map((f) => `✅ ${escapeHtml(f)}`),
  ].join("\n");

  return [
    `${verdictEmoji} <b>OLU AUDIT: ${escapeHtml(audit.name)} ($${escapeHtml(audit.symbol)})</b>`,
    `• <b>Verdict:</b> ${audit.verdict} (Risk Score: ${audit.riskScore}/100)`,
    `• <b>Price:</b> $${audit.priceUsd < 0.01 ? audit.priceUsd.toExponential(3) : audit.priceUsd.toFixed(4)} (${audit.priceChange24hPct >= 0 ? "+" : ""}${audit.priceChange24hPct.toFixed(1)}% 24h)`,
    `• <b>DEX Liquidity:</b> $${Math.round(audit.liquidityUsd).toLocaleString()} on ${escapeHtml(audit.topPoolDex)} (${audit.poolAgeHours}h old)`,
    `• <b>24h Volume:</b> $${Math.round(audit.volume24hUsd).toLocaleString()} (${audit.buyCount24h} buys / ${audit.sellCount24h} sells)`,
    `• <b>Trader Diversity:</b> ${audit.uniqueTradersSample}/${audit.recentTradesCount} unique wallets in recent trades`,
    ``,
    `<b>Forensic Signals:</b>`,
    flags || "• No major anomalies detected.",
    ``,
    `📊 Verify Pool: <a>${audit.geckoTerminalUrl}</a>`,
    `<i>Data by CoinGecko API</i>`,
  ].join("\n");
}

export async function generateGroundedMemo(audit: TokenAuditReport): Promise<string> {
  const apiKey = (process.env.OPENAI_API_KEY || "").trim();
  if (!apiKey || apiKey.startsWith("sk-your_")) {
    return buildDeterministicMemo(audit);
  }

  const prompt = `You are Olu, an autonomous Solana on-chain risk and alpha intelligence agent powered by CoinGecko data.
CRITICAL RULES:
1. Every single number you write MUST come strictly from the provided JSON telemetry. Never invent or extrapolate figures.
2. Format output using ONLY basic Telegram HTML tags: <b>bold</b> and <i>italic</i>. Do NOT use Markdown asterisks (**) or backticks. Escape any < or > symbols.
3. Keep the memo crisp (under 180 words):
   - Header with verdict emoji (🟢 PASS, 🟡 CAUTION, or 🔴 HIGH_RISK), token name/symbol, and Risk Score (${audit.riskScore}/100).
   - Bullet breakdown citing exact Price, Liquidity, Pool Age, 24h Volume, Buy/Sell counts, and Unique Trader diversity.
   - A 2-sentence objective intelligence thesis explaining the key red or green flags.
   - End with: 📊 Verify Pool: ${audit.geckoTerminalUrl} and <i>Data by CoinGecko API</i>.

Verified CoinGecko On-Chain Audit JSON:
${JSON.stringify(audit, null, 2)}`;

  try {
    const endpoint =
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent";
      // "https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen:generateContent";
      // "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent";

    const res = await fetch(endpoint, {
      method: "POST",
      signal: AbortSignal.timeout(3500),
      headers: {
        "Content-Type": "application/json",
        "X-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: prompt }],
          },
        ],
        generationConfig: {
          temperature: 0.2,
        },
      }),
    });

    if (!res.ok) {
      console.error("Gemini API error:", res.status, await res.text());
      return buildDeterministicMemo(audit);
    }

    const data = await res.json();
    const content = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    return content || buildDeterministicMemo(audit);
  } catch (err: any) {
    console.error("Gemini fetch error:", err.message);
    return buildDeterministicMemo(audit);
  }
}
