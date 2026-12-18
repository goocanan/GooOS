import React, { Suspense } from "react";
import { ForgeProvider } from "@/components/forge/ForgeProvider";

export default function ForgeLayout({ children }: { children: React.ReactNode }) {
  return (
    <ForgeProvider>
      <Suspense
        fallback={
          <div className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center text-xs">
            Memuat GooForge Workspace...
          </div>
        }
      >
        {children}
      </Suspense>
    </ForgeProvider>
  );
}
