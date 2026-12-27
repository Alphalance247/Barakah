"use client";

import { useState } from "react";
import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { GlobalErrorToast } from "@/components/common/GlobalErrorToast";
import { PwaInstallPrompt } from "@/components/common/PwaInstallPrompt";
import { useTheme } from "@/hooks/useTheme";
import { showErrorToast } from "@/lib/errorToast";

function ThemeSynchronizer() {
  // Keeps `<html data-theme>` and `<meta name="color-scheme">` synced across every route, tab, and OS switch
  useTheme();
  return null;
}

interface QueryProviderProps {
  children: React.ReactNode;
}

export function QueryProvider({ children }: QueryProviderProps) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        queryCache: new QueryCache({
          onError: (error) => {
            if (error instanceof Error && error.message) {
              showErrorToast(error.message);
            }
          },
        }),
        mutationCache: new MutationCache({
          onError: (error) => {
            if (error instanceof Error && error.message) {
              showErrorToast(error.message);
            }
          },
        }),
        defaultOptions: {
          queries: {
            staleTime: 0,
            refetchOnMount: "always",
            refetchOnWindowFocus: false,
            retry: 1,
          },
          mutations: {
            retry: 0,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeSynchronizer />
      {children}
      <PwaInstallPrompt />
      <GlobalErrorToast />
    </QueryClientProvider>
  );
}
