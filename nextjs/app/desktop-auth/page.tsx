/**
 * /app/desktop-auth/page.tsx
 *
 * Bridge page: the UXP panel opens this in the user's browser.
 * After Clerk confirms the session, we POST the token to the local server
 * and show a "Return to Premiere" confirmation.
 *
 * URL format: /desktop-auth?port=3847
 */

import { auth, currentUser } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import DesktopAuthClient from './DesktopAuthClient';

interface PageProps {
  searchParams: Promise<{ port?: string }>;
}

export default async function DesktopAuthPage({ searchParams }: PageProps) {
  const { userId } = await auth();
  const params = await searchParams;
  const port = parseInt(params.port || '3847', 10);

  // Guard: port must be our known port to prevent open-redirect abuse
  if (port !== 3847) {
    return <p>Invalid request.</p>;
  }

  // If not signed in, redirect to sign-in and come back here
  if (!userId) {
    redirect(`/sign-in?redirect_url=/desktop-auth?port=${port}`);
  }

  const user = await currentUser();

  return (
    <DesktopAuthClient
      port={port}
      userEmail={user?.emailAddresses[0]?.emailAddress ?? ''}
    />
  );
}
