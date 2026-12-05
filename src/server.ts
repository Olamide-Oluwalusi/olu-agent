import dns from "node:dns";
dns.setDefaultResultOrder("ipv4first");

import { Hono } from "hono";
import { cors } from "hono/cors";
import { serve } from "@hono/node-server";
import {
  startOluTelegramAgent,
  runAuditPipeline,
  activityFeed,
} from "./agent/telegram.js";

const app = new Hono();
app.use("*", cors());

// 1. Live Agent Status & Autonomous Audit Feed
app.get("/api/feed", (c) => {
  return c.json({
    agent: "Olu — Autonomous Solana Pool & Rug Intelligence Agent",
    attribution: "Data by CoinGecko API",
    totalAuditsInSession: activityFeed.length,
    feed: activityFeed,
  });
});

// 2. On-Demand Audit Endpoint (Useful for testing & curl demos)
app.get("/api/audit/:mint", async (c) => {
  try {
    const result = await runAuditPipeline(c.req.param("mint"), "HTTP_API");
    return c.json(result);
  } catch (err: any) {
    return c.json({ error: err.message }, 400);
  }
});

// 3. Solana Action / Blink Metadata Endpoint (Lets Solana wallets/X inspect any token's risk live)
app.get("/api/blink/:mint", async (c) => {
  const mint = c.req.param("mint");
  try {
    const { audit } = await runAuditPipeline(mint, "HTTP_API");
    const badge = audit.verdict === "PASS" ? "SAFE" : audit.verdict;
    return c.json({
      icon: "https://coingecko.com",
      title: `Olu Audit: $${audit.symbol} [${badge} — Risk ${audit.riskScore}/100]`,
      description: `Liquidity: $${Math.round(audit.liquidityUsd).toLocaleString()} | 24h Vol: $${Math.round(audit.volume24hUsd).toLocaleString()} | Pool Age: ${audit.poolAgeHours}h. ${audit.redFlags[0] || audit.greenFlags[0] || ""}`,
      label: `View on GeckoTerminal`,
      links: {
        actions: [
          {
            label: `Inspect $${audit.symbol} Pool`,
            href: audit.geckoTerminalUrl,
          },
        ],
      },
    });
  } catch (err: any) {
    return c.json({ error: err.message }, 400);
  }
});

// 4. Clean Live Agent Monitor Page (Shows autonomous scout logs & lets judges trigger an audit)
app.get("/", (c) => {
  const rows = activityFeed
    .map(
      (item) => `
      <div style="background:#11151c;border:1px solid #232a36;border-radius:14px;padding:16px;margin-bottom:12px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <div>
            <strong style="color:#fff;font-size:15px;">$${item.symbol}</strong>
            <span style="color:#6b7280;font-size:12px;margin-left:8px;">${item.mint}</span>
          </div>
          <span style="font-size:11px;font-weight:700;padding:3px 9px;border-radius:6px;background:${
            item.verdict === "PASS"
              ? "rgba(16,185,129,0.15);color:#10b981"
              : item.verdict === "CAUTION"
              ? "rgba(245,158,11,0.15);color:#fbbf24"
              : "rgba(239,68,68,0.15);color:#f87171"
          };">${item.verdict} (${item.riskScore}/100)</span>
        </div>
        <pre style="white-space:pre-wrap;font-family:ui-monospace,monospace;font-size:12px;color:#d1d5db;margin:0;line-height:1.5;">${item.memo}</pre>
        <div style="font-size:11px;color:#6b7280;margin-top:8px;">Trigger: ${item.trigger} &bull; ${item.timestamp}</div>
      </div>`
    )
    .join("");

  return c.html(`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Olu — Autonomous Solana Pool & Rug Intelligence Agent</title>
</head>
<body style="background:#090b10;color:#f3f4f6;font-family:system-ui,sans-serif;max-width:780px;margin:0 auto;padding:32px 20px;">
  <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #1f2633;padding-bottom:16px;margin-bottom:24px;">
    <div>
      <h1 style="margin:0;font-size:22px;color:#fff;">🛡️ Olu — Autonomous Solana Intelligence Agent</h1>
      <p style="margin:4px 0 0;font-size:13px;color:#9ca3af;">24/7 CoinGecko Megafilter Scout + OpenAI Grounded Due-Diligence &amp; Telegram Bot</p>
    </div>
    <a href="https://coingecko.com" target="_blank" style="color:#10b981;font-size:12px;text-decoration:none;">Data by CoinGecko API</a>
  </div>
  <div style="margin-bottom:20px;font-size:13px;color:#9ca3af;">
    Autonomous Scout Feed (${activityFeed.length} audits recorded) &bull; Refresh page or test <code>/api/audit/&lt;MINT&gt;</code>
  </div>
  ${rows || '<div style="color:#6b7280;">Running initial CoinGecko Megafilter scan... refresh in 5 seconds.</div>'}
</body>
</html>`);
});

// Boot Telegram Bot + Autonomous Scout Loop
startOluTelegramAgent();

const port = Number(process.env.PORT || 3001);
console.log(`Olu Agent Server running on http://localhost:${port}`);
serve({ fetch: app.fetch, port });
