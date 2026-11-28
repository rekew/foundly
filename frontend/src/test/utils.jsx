import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createStore, Provider as JotaiProvider } from 'jotai'

/** Fresh QueryClient + Jotai store per test, so no state leaks between tests. */
export function createWrapper({ store = createStore(), queries = {} } = {}) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity, ...queries },
      mutations: { retry: false },
    },
  })
  function Wrapper({ children }) {
    return (
      <JotaiProvider store={store}>
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      </JotaiProvider>
    )
  }
  return { Wrapper, queryClient, store }
}
