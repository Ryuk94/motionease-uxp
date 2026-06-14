/**
 * GET /api/desktop/bundle-url
 *
 * Returns the URL to the current Remotion bundle.
 * Used by the UXP panel to know where to download the composition bundle.
 *
 * This implements the recommended "Option A" strategy: remote S3-hosted bundle.
 * See CLAUDE.md for details on bundle distribution strategies.
 */

import { NextResponse } from 'next/server';

export async function GET() {
  const bundleUrl = process.env.REMOTION_BUNDLE_URL;

  if (!bundleUrl) {
    return NextResponse.json(
      { error: 'Remotion bundle URL not configured' },
      { status: 500 }
    );
  }

  return NextResponse.json({ url: bundleUrl });
}
