/**
 * GET /api/desktop/download?platform=windows
 *
 * Returns a signed short-lived download URL for the installer.
 * Requires authentication (prevents unauthenticated downloads if desired).
 *
 * Store the .exe on S3 and generate a presigned URL, or redirect to a
 * public GitHub Releases URL for simpler distribution.
 */

import { auth } from '@clerk/nextjs/server';
import { NextRequest, NextResponse } from 'next/server';

// Installer URLs (configured via environment variables)
const INSTALLER_URLS = {
  windows: process.env.INSTALLER_WINDOWS_URL || '',
  // mac: process.env.INSTALLER_MAC_URL (future)
};

export async function GET(req: NextRequest) {
  // Optional: require sign-in to download
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json({ error: 'Sign in to download' }, { status: 401 });
  }

  const platform = req.nextUrl.searchParams.get('platform') ?? 'windows';
  const url = INSTALLER_URLS[platform as keyof typeof INSTALLER_URLS];

  if (!url) {
    return NextResponse.json(
      { error: `Platform not supported or installer URL not configured for ${platform}` },
      { status: 400 }
    );
  }

  // Redirect to the installer URL
  return NextResponse.redirect(url);
}
