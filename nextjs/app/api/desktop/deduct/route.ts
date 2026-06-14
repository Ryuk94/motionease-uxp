/**
 * POST /api/desktop/deduct
 *
 * Deducts render credits atomically via Upstash Redis.
 * Called by the local server just before spawning a render.
 *
 * Body: { amount: number }  (usually 1)
 * Returns: { creditsRemaining: number }
 */

import { jwtVerify, importSPKI } from 'jose';
import { NextRequest, NextResponse } from 'next/server';
import { Redis } from '@upstash/redis';

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
});

let cachedKey: Awaited<ReturnType<typeof importSPKI>> | null = null;

async function getVerificationKey() {
  if (!cachedKey && process.env.CLERK_JWT_KEY) {
    cachedKey = await importSPKI(process.env.CLERK_JWT_KEY, 'RS256');
  }
  return cachedKey;
}

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get('authorization');
  if (!authHeader?.startsWith('Bearer ')) {
    return NextResponse.json({ error: 'Missing token' }, { status: 401 });
  }

  let payload;
  try {
    const key = await getVerificationKey();
    if (!key) throw new Error('CLERK_JWT_KEY not configured');

    const verified = await jwtVerify(authHeader.slice(7), key);
    payload = verified.payload;
  } catch {
    return NextResponse.json({ error: 'Invalid token' }, { status: 401 });
  }

  const { amount = 1 } = await req.json();
  const userId = payload.sub as string;
  const key = `credits:${userId}`;

  // Atomic check-and-decrement using a Lua script via Upstash
  // Returns new balance, or -1 if insufficient credits
  const luaScript = `
    local current = tonumber(redis.call('GET', KEYS[1]) or '0')
    local amount = tonumber(ARGV[1])
    if current < amount then
      return -1
    end
    return redis.call('DECRBY', KEYS[1], amount)
  `;

  const result = await redis.eval(luaScript, [key], [amount]) as number;

  if (result === -1) {
    return NextResponse.json({ error: 'Insufficient credits' }, { status: 402 });
  }

  return NextResponse.json({ creditsRemaining: result });
}
