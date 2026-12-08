"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Store } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { FirebaseConfigNotice } from "@/components/FirebaseConfigNotice";
import { ShopOnboarding } from "@/components/onboarding/ShopOnboarding";

interface ProtectedRouteProps {
  children: React.ReactNode;
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const router = useRouter();
  const { user, shop, authLoading, shopLoading, isConfigured } = useAuth();

  useEffect(() => {
    if (isConfigured && !authLoading && !user) {
      router.replace("/login");
    }
  }, [isConfigured, authLoading, user, router]);

  if (!isConfigured) {
    return <FirebaseConfigNotice />;
  }

  if (authLoading || (user && shopLoading)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 px-4">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm">
          <Store className="h-6 w-6" />
        </div>
        <div className="flex items-center gap-2 text-sm font-medium text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
          Loading QuiteLedger...
        </div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  if (!shop) {
    return <ShopOnboarding />;
  }

  return <>{children}</>;
}
