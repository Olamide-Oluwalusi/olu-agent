import dns from "node:dns";
dns.setDefaultResultOrder("ipv4first");

const cache = new Map<string, { data: any; expiresAt: number }>();

async function cgFetch(path: string, ttlSeconds = 45) {
  const apiKey = (process.env.COINGECKO_API_KEY || "").trim();
  const baseUrl = (
    process.env.COINGECKO_BASE_URL || "https://coingecko.com"
  )
    .trim()
    .replace(/\/+$/, "");

  if (!apiKey) throw new Error("COINGECKO_API_KEY is missing in .env");

  const now = Date.now();
  const cached = cache.get(path);
  if (cached && cached.expiresAt > now) return cached.data;

  const fullUrl = `${baseUrl}${path.startsWith("/") ? path : `/${path}`}`;
  const res = await fetch(fullUrl, {
    headers: {
      accept: "application/json",
      "x-cg-pro-api-key": apiKey,
    },
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`CoinGecko API error (${res.status}): ${errText.slice(0, 150)}`);
  }

  const data = await res.json();
  cache.set(path, { data, expiresAt: now + ttlSeconds * 1000 });
  return data;
}

export interface TokenAuditReport {
  mint: string;
  symbol: string;
  name: string;
  priceUsd: number;
  fdvUsd: number;
  marketCapUsd: number;
  topPoolAddress: string;
  topPoolDex: string;
  poolCreatedAt: string;
  poolAgeHours: number;
  liquidityUsd: number;
  volume24hUsd: number;
  priceChange24hPct: number;
  buyCount24h: number;
  sellCount24h: number;
  recentTradesCount: number;
  uniqueTradersSample: number;
  riskScore: number; // 0 (Safe) to 100 (Extreme Risk)
  verdict: "PASS" | "CAUTION" | "HIGH_RISK";
  redFlags: string[];
  greenFlags: string[];
  geckoTerminalUrl: string;
}

export async function auditSolanaToken(mint: string): Promise<TokenAuditReport> {
  const cleanMint = mint.trim();

  // 1. Fetch token market data + top pools from CoinGecko Onchain API
  const tokenRes = await cgFetch(
    `/onchain/networks/solana/tokens/${cleanMint}?include=top_pools`,
    45
  );

  const attrs = tokenRes?.data?.attributes;
  if (!attrs) throw new Error("Token not found on Solana via CoinGecko");

  const symbol = attrs.symbol || "UNKNOWN";
  const name = attrs.name || "Unknown Token";
  const priceUsd = parseFloat(attrs.price_usd || "0");
  const fdvUsd = parseFloat(attrs.fdv_usd || "0");
  const marketCapUsd = parseFloat(attrs.market_cap_usd || attrs.fdv_usd || "0");

  const includedPools = tokenRes?.included || [];
  const topPool = includedPools[0];
  const poolAttrs = topPool?.attributes || {};

  const topPoolAddress = poolAttrs.address || "";
  const topPoolDex = topPool?.relationships?.dex?.data?.id || "Solana DEX";
  const poolCreatedAt = poolAttrs.pool_created_at || new Date().toISOString();
  const poolAgeHours = Math.max(
    0.1,
    Number(((Date.now() - new Date(poolCreatedAt).getTime()) / 3_600_000).toFixed(1))
  );

  const liquidityUsd = parseFloat(poolAttrs.reserve_in_usd || "0");
  const volume24hUsd = parseFloat(poolAttrs.volume_usd?.h24 || "0");
  const priceChange24hPct = parseFloat(poolAttrs.price_change_percentage?.h24 || "0");
  const buyCount24h = Number(poolAttrs.transactions?.h24?.buys || 0);
  const sellCount24h = Number(poolAttrs.transactions?.h24?.sells || 0);

  // 2. Sample recent trades on top pool to check organic trader diversity vs wash trading
  let recentTradesCount = 0;
  let uniqueTradersSample = 0;

  if (topPoolAddress) {
    try {
      const tradesRes = await cgFetch(
        `/onchain/networks/solana/pools/${topPoolAddress}/trades`,
        30
      );
      const trades = tradesRes?.data || [];
      recentTradesCount = trades.length;
      const wallets = new Set(
        trades.map((t: any) => t?.attributes?.tx_from_address).filter(Boolean)
      );
      uniqueTradersSample = wallets.size;
    } catch {
      // Non-fatal if pool trades endpoint is momentarily rate-limited
    }
  }

  // 3. Deterministic Risk Scoring Engine (Grounded in Hard CoinGecko Metrics)
  let riskScore = 15; // Baseline crypto risk
  const redFlags: string[] = [];
  const greenFlags: string[] = [];

  if (liquidityUsd < 10_000) {
    riskScore += 35;
    redFlags.push(`Critical thin liquidity ($${Math.round(liquidityUsd).toLocaleString()})`);
  } else if (liquidityUsd < 50_000) {
    riskScore += 15;
    redFlags.push(`Moderate liquidity ($${Math.round(liquidityUsd).toLocaleString()}) — high slippage risk`);
  } else {
    greenFlags.push(`Deep DEX liquidity ($${Math.round(liquidityUsd).toLocaleString()})`);
  }

  if (poolAgeHours < 6) {
    riskScore += 20;
    redFlags.push(`Brand-new pool (${poolAgeHours}h old) — elevated early rug risk`);
  } else if (poolAgeHours > 168) {
    riskScore -= 5;
    greenFlags.push(`Established pool (${Math.round(poolAgeHours / 24)} days old)`);
  }

  // Volume-to-liquidity ratio check (detect artificial wash volume)
  if (liquidityUsd > 0 && volume24hUsd / liquidityUsd > 25) {
    riskScore += 15;
    redFlags.push(`Abnormal 24h volume/liquidity ratio (${(volume24hUsd / liquidityUsd).toFixed(1)}x)`);
  }

  // Unique wallet diversity check from recent trades
  if (recentTradesCount >= 10 && uniqueTradersSample / recentTradesCount < 0.35) {
    riskScore += 20;
    redFlags.push(`Low trader diversity (${uniqueTradersSample} unique wallets in last ${recentTradesCount} trades — possible wash trading)`);
  } else if (recentTradesCount >= 10) {
    greenFlags.push(`Organic trader flow (${uniqueTradersSample}/${recentTradesCount} unique wallets in recent trades)`);
  }

  // Heavy sell pressure check
  if (buyCount24h + sellCount24h > 20 && sellCount24h > buyCount24h * 1.8) {
    riskScore += 10;
    redFlags.push(`Heavy sell pressure (${sellCount24h} sells vs ${buyCount24h} buys in 24h)`);
  }

  riskScore = Math.min(100, Math.max(0, riskScore));
  const verdict = riskScore >= 60 ? "HIGH_RISK" : riskScore >= 35 ? "CAUTION" : "PASS";

  return {
    mint: cleanMint,
    symbol,
    name,
    priceUsd,
    fdvUsd,
    marketCapUsd,
    topPoolAddress,
    topPoolDex,
    poolCreatedAt,
    poolAgeHours,
    liquidityUsd,
    volume24hUsd,
    priceChange24hPct,
    buyCount24h,
    sellCount24h,
    recentTradesCount,
    uniqueTradersSample,
    riskScore,
    verdict,
    redFlags,
    greenFlags,
    geckoTerminalUrl: `https://geckoterminal.com/solana/pools/${topPoolAddress || cleanMint}`,
  };
}

// Exclusive CoinGecko Analyst Endpoint: Megafilter for Autonomous New-Pool Scouting
export async function scanNewSolanaPools(): Promise<string[]> {
  const res = await cgFetch(
    `/onchain/pools/megafilter?networks=solana&sort=h24_volume_usd_desc&reserve_in_usd_min=15000&h24_volume_usd_min=25000&page=1`,
    60
  );

  const pools = res?.data || [];
  const baseTokenMints: string[] = [];

  for (const pool of pools.slice(0, 8)) {
    const baseTokenId: string = pool?.relationships?.base_token?.data?.id || "";
    // CoinGecko ID format is "solana_<MINT_ADDRESS>"
    if (baseTokenId.startsWith("solana_")) {
      const mint = baseTokenId.replace("solana_", "");
      if (!baseTokenMints.includes(mint)) baseTokenMints.push(mint);
    }
  }

  return baseTokenMints;
}
