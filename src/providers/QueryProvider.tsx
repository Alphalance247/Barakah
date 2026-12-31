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
import { ApiClientError, isTransientApiError } from "@/lib/apiClient";
import { showErrorToast } from "@/lib/errorToast";

function ThemeSynchronizer() {
  // Keeps `<html data-theme>` and `<meta name="color-scheme">` synced across every route, tab, and OS switch
  useTheme();
  return null;
}

function surfaceQueryError(error: unknown): void {
  if (error instanceof ApiClientError) {
    if (error.alreadyToasted) return;
    const isAuthPrompt =
      error.statusCode === 401 &&
      (error.code === "AUTH_REQUIRED" || error.code === "HTTP_401");
    showErrorToast(
      isAuthPrompt ? "Sign in to continue" : error.message,
      isAuthPrompt
        ? { action: { label: "Sign in", href: "/auth?mode=login" } }
        : undefined
    );
    return;
  }
  if (error instanceof Error && error.message) {
    showErrorToast(error.message);
  }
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
            surfaceQueryError(error);
          },
        }),
        mutationCache: new MutationCache({
          onError: (error) => {
            surfaceQueryError(error);
          },
        }),
        defaultOptions: {
          queries: {
            staleTime: 0,
            refetchOnMount: "always",
            refetchOnWindowFocus: false,
            // Automatically retry up to 2 times with calm backoff on transient timeouts / 502-504 only
            retry: (failureCount, error) => {
              if (failureCount >= 2) return false;
              return isTransientApiError(error);
            },
            retryDelay: (attemptIndex) =>
              Math.min(1500 * 2 ** attemptIndex, 6000),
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
