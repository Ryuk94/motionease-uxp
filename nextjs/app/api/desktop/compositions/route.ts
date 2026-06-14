/**
 * GET /api/desktop/compositions
 *
 * Returns the authenticated user's available Remotion compositions.
 * Requires a valid Bearer token from the motionease-desktop JWT template.
 */

import { jwtVerify, importSPKI } from 'jose';
import { NextRequest, NextResponse } from 'next/server';

let cachedKey: Awaited<ReturnType<typeof importSPKI>> | null = null;

async function getVerificationKey() {
  if (!cachedKey && process.env.CLERK_JWT_KEY) {
    cachedKey = await importSPKI(process.env.CLERK_JWT_KEY, 'RS256');
  }
  return cachedKey;
}

export async function GET(req: NextRequest) {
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

  // TODO: Query your database/CMS for user's compositions
  // For now, return a placeholder list. Replace with actual data fetching.
  const userId = payload.sub as string;

  // Example: fetch from your compositions table filtered by userId
  // const compositions = await db.compositions.findMany({ where: { userId } });

  const compositions = [
    { id: 'promo-01', label: 'Social Media Promo' },
    { id: 'explainer-01', label: 'Explainer Video' },
    { id: 'intro-01', label: '10-second Intro' },
  ];

  return NextResponse.json({ compositions });
}
