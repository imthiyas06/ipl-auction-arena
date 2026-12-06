'use client';

import { Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AuthCard } from '@/components/AuthCard';

function AuthPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next') || '/';

  return (
    <div className="stadium-bg flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <AuthCard onSuccess={() => router.push(nextPath)} />
      </div>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense fallback={<div className="flex-1 bg-[#070B14]" />}>
      <AuthPageInner />
    </Suspense>
  );
}
