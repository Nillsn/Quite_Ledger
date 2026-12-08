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
        }}
      />
    </AuthProvider>
  );
}
