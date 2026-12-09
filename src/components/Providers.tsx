"use client";

import React from "react";
import { Toaster } from "sonner";
import { AuthProvider } from "@/context/AuthContext";
import { DueCollectionProvider } from "@/context/DueCollectionContext";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <DueCollectionProvider>{children}</DueCollectionProvider>
      <Toaster
        position="top-center"
        richColors
        closeButton
        toastOptions={{
          duration: 3500,
          className:
            "!rounded-2xl !border !border-slate-200/80 !shadow-lg !font-sans !text-sm",
        }}
      />
    </AuthProvider>
  );
}
