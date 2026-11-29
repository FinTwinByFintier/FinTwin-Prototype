import { QueryClient } from "@tanstack/react-query";

/* One shared cache. Financial data is never written to browser storage —
   it is refetched from the API (sessions are httpOnly cookies). Mutations
   invalidate the keys they affect (see PROFILE_DERIVED_KEYS in lib/api). */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30 * 1000,
      refetchOnWindowFocus: false,
      retry: (count, err) => {
        const status = (err as { status?: number })?.status ?? 0;
        if (status >= 400 && status < 500) return false;
        return count < 1;
      },
    },
  },
});
