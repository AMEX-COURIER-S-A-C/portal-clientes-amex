'use client';

import React, { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { usePortalSession } from '@/components/portal/PortalShell';
import RotulosBoletasView from '@/components/rotulos/RotulosBoletasView';

export default function RotulosBoletasPage() {
  const router = useRouter();
  const { isSuperadmin, canAccessRotulos } = usePortalSession();
  const hasAccess = isSuperadmin || canAccessRotulos;

  useEffect(() => {
    if (!hasAccess) {
      router.replace('/warehouse');
    }
  }, [hasAccess, router]);

  if (!hasAccess) {
    return null;
  }

  return <RotulosBoletasView />;
}
