import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

import { env } from '../env';

function initFirebaseAdmin() {
  // Guard against double init (e.g. watch-mode reloads).
  if (getApps().length > 0) return getApps()[0];
  return initializeApp({
    credential: cert({
      projectId: env.FIREBASE_PROJECT_ID,
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      // Un-escape literal \n (e.g. env injected by Docker/CI). dotenv already
      // expands \n inside double quotes, in which case this is a no-op.
      privateKey: env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
    }),
  });
}

const app = initFirebaseAdmin();
export const firebaseAdminAuth = getAuth(app);
