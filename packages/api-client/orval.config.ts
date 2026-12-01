import { defineConfig } from 'orval';

/**
 * openapi.json (written by `pnpm openapi:generate` from the Nest controllers)
 * → typed fetchers + TanStack Query v5 hooks in src/generated.
 * Run with `pnpm codegen` from the repo root.
 */
export default defineConfig({
  pm: {
    input: {
      target: '../../openapi.json',
    },
    output: {
      mode: 'tags-split', // one folder per @ApiTags group: projects/, tasks/
      target: './src/generated',
      schemas: './src/generated/model',
      client: 'react-query',
      httpClient: 'fetch',
      clean: true,
      formatter: 'prettier',
      mock: false,
      override: {
        mutator: {
          path: './src/http-client.ts',
          name: 'customFetch',
        },
        fetch: {
          // Functions resolve to the response body; errors are thrown by
          // customFetch (ApiClientError), so there is no { data, status } wrapper.
          includeHttpResponseReturnType: false,
        },
        // orval's defaults pick the hook per verb: GET → useQuery, everything
        // else → useMutation. (Setting useQuery/useMutation here would force
        // one kind onto every operation.) Queries forward the AbortSignal.
        query: {
          signal: true,
        },
      },
    },
  },
});
