/**
 * POST /api/desktop/validate
 *
 * Called by the local render server to verify that the Clerk token
 * is valid and return the user's current credit balance.
 *
 * Body: (none — token in Authorization: Bearer header)
 * Returns: { user: { id, email }, creditsRemaining }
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

  const token = authHeader.slice(7);

  // Verify the JWT using the public key from Clerk JWT template
  let payload;
  try {
    const key = await getVerificationKey();
    if (!key) throw new Error('CLERK_JWT_KEY not configured');

    const verified = await jwtVerify(token, key);
    payload = verified.payload;
  } catch {
    return NextResponse.json({ error: 'Invalid or expired token' }, { status: 401 });
  }

  const userId = payload.sub as string;
  const email = payload.email as string ?? '';

  // Fetch credit balance from Redis
  const credits = await redis.get<number>(`credits:${userId}`) ?? 0;

  return NextResponse.json({
    user: { id: userId, email },
    creditsRemaining: credits,
  });
}
