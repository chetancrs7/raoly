import { APP_NAME } from '@pm/shared';

import { env } from '@/lib/env';

export default function HomePage() {
  const date = new Date().toISOString().slice(0, 10);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-2">
      <h1 className="text-4xl font-bold">{APP_NAME}</h1>
      <p className="text-gray-500">Bootstrapped on {date}</p>
      <p className="text-gray-500">API: {env.NEXT_PUBLIC_API_URL}</p>
    </main>
  );
}
