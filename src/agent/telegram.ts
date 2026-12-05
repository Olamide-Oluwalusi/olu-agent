import { Bot } from "grammy";
import { auditSolanaToken, scanNewSolanaPools, TokenAuditReport } from "../services/coingecko.js";
import { generateGroundedMemo } from "./synthesizer.js";

export interface AgentActivityLog {
  id: string;
  timestamp: string;
  trigger: "AUTONOMOUS_SCOUT" | "TELEGRAM_USER" | "HTTP_API";
  mint: string;
  symbol: string;
  verdict: string;
  riskScore: number;
  memo: string;
}

export const activityFeed: AgentActivityLog[] = [];
const seenMints = new Set<string>();

function recordActivity(
  trigger: AgentActivityLog["trigger"],
  audit: TokenAuditReport,
  memo: string
) {
  activityFeed.unshift({
    id: `${Date.now()}-${audit.mint.slice(0, 6)}`,
    timestamp: new Date().toISOString(),
    trigger,
    mint: audit.mint,
    symbol: audit.symbol,
    verdict: audit.verdict,
    riskScore: audit.riskScore,
    memo,
  });
  if (activityFeed.length > 30) activityFeed.pop();
}

export async function runAuditPipeline(
  mint: string,
  trigger: AgentActivityLog["trigger"]
): Promise<{ audit: TokenAuditReport; memo: string }> {
  const audit = await auditSolanaToken(mint);
  const memo = await generateGroundedMemo(audit);
  recordActivity(trigger, audit, memo);
  return { audit, memo };
}

export function startOluTelegramAgent() {
  const token = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
  const alertChatId = (process.env.TELEGRAM_ALERT_CHAT_ID || "").trim();
  const intervalMins = Math.max(5, Number(process.env.SCOUT_INTERVAL_MINUTES || "15"));

  let bot: Bot | null = null;

  if (token && !token.startsWith("your_telegram")) {
    bot = new Bot(token);

    bot.command("start", (ctx) =>
      ctx.reply(
        [
          "🛡️ *Olu — Autonomous Solana Pool & Rug Intelligence Agent*",
          "",
          "I monitor new Solana DEX pools via CoinGecko's on-chain Megafilter and audit token liquidity, wash-trading signals, and holder/trader diversity.",
          "",
          "*Commands:*",
          "• `/audit <SOLANA_TOKEN_MINT>` — Deep forensic audit on any Solana token",
          "• `/scout` — Run an instant live scan of trending new Solana pools",
          "• Or simply paste any Solana token address directly in chat!",
          "",
          "_Powered by CoinGecko API_",
        ].join("\n"),
        { parse_mode: "Markdown" }
      )
    );

    bot.command("audit", async (ctx) => {
      const mint = ctx.match?.trim();
      if (!mint) {
        return ctx.reply("Please provide a Solana token mint address. Example:\n`/audit DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263`", {
          parse_mode: "Markdown",
        });
      }

      const waitMsg = await ctx.reply("🔍 Querying CoinGecko on-chain pools, trades & liquidity depth...");
      try {
        const { memo } = await runAuditPipeline(mint, "TELEGRAM_USER");
        await ctx.api.editMessageText(ctx.chat.id, waitMsg.message_id, memo, {
          parse_mode: "Markdown",
          link_preview_options: { is_disabled: true },
        });
      } catch (err: any) {
        await ctx.api.editMessageText(
          ctx.chat.id,
          waitMsg.message_id,
          `❌ Audit failed: ${err.message}`
        );
      }
    });

    bot.command("scout", async (ctx) => {
      const waitMsg = await ctx.reply("📡 Scanning Solana pools via CoinGecko Megafilter...");
      try {
        const mints = await scanNewSolanaPools();
        if (mints.length === 0) {
          return ctx.api.editMessageText(ctx.chat.id, waitMsg.message_id, "No qualifying pools found right now.");
        }

        // Audit the top 2 discoveries immediately
        const results = [];
        for (const mint of mints.slice(0, 2)) {
          const { memo } = await runAuditPipeline(mint, "TELEGRAM_USER");
          results.push(memo);
        }

        await ctx.api.editMessageText(
          ctx.chat.id,
          waitMsg.message_id,
          results.join("\n\n──────────────\n\n"),
          { parse_mode: "Markdown", link_preview_options: { is_disabled: true } }
        );
      } catch (err: any) {
        await ctx.api.editMessageText(
          ctx.chat.id,
          waitMsg.message_id,
          `❌ Scout scan failed: ${err.message}`
        );
      }
    });

    // Also respond if user pastes a raw 32-44 char Base58 Solana address
    bot.on("message:text", async (ctx) => {
      const text = ctx.message.text.trim();
      if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(text)) {
        const waitMsg = await ctx.reply("🔍 Auditing Solana contract via CoinGecko...");
        try {
          const { memo } = await runAuditPipeline(text, "TELEGRAM_USER");
          await ctx.api.editMessageText(ctx.chat.id, waitMsg.message_id, memo, {
            parse_mode: "Markdown",
            link_preview_options: { is_disabled: true },
          });
        } catch (err: any) {
          await ctx.api.editMessageText(
            ctx.chat.id,
            waitMsg.message_id,
            `❌ Could not audit address: ${err.message}`
          );
        }
      }
    });

    bot.catch((err) => console.error("Telegram bot error:", err.message));
    bot.start();
    console.log("🤖 Olu Telegram Bot is online and listening!");
  } else {
    console.log("⚠️ TELEGRAM_BOT_TOKEN not set — running Olu in Autonomous Scout + HTTP API mode.");
  }

  // Autonomous Background Scout Loop (runs immediately on boot, then every N minutes)
  const runAutonomousCycle = async () => {
    try {
      console.log("📡 [Olu Scout] Scanning Solana pools via CoinGecko Megafilter...");
      const mints = await scanNewSolanaPools();
      for (const mint of mints.slice(0, 3)) {
        if (seenMints.has(mint)) continue;
        seenMints.add(mint);

        const { audit, memo } = await runAuditPipeline(mint, "AUTONOMOUS_SCOUT");
        console.log(`✅ [Olu Scout] Audited $${audit.symbol} -> ${audit.verdict} (${audit.riskScore}/100)`);

        if (bot && alertChatId) {
          await bot.api.sendMessage(alertChatId, memo, {
            parse_mode: "Markdown",
            link_preview_options: { is_disabled: true },
          });
        }
      }
    } catch (err: any) {
      console.error("⚠️ [Olu Scout] Cycle error:", err.message);
    }
  };

  runAutonomousCycle();
  setInterval(runAutonomousCycle, intervalMins * 60 * 1000);
}
