'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { LoadingState } from '@/components/feedback/States';

export default function LegacyInviteRedirectPage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();

  useEffect(() => {
    const token = params.token ?? '';
    router.replace(`/accept-invite?token=${encodeURIComponent(token)}`);
  }, [params.token, router]);

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <LoadingState message="Opening invitation..." />
    </div>
  );
}
