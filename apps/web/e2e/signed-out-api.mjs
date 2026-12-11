// A stand-in for the API when none is running (CI's accessibility step):
// every session check answers "signed out", anything else 404s. Enough for
// the signed-out pages to render; the signed-in ones need the real API.
// Listens on NEXT_PUBLIC_API_URL's port, the one the build points at.
import { createServer } from 'node:http';

const port = Number(new URL(process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001').port || 80);

createServer((req, res) => {
  if (req.method === 'GET' && req.url?.startsWith('/api/auth/get-session')) {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end('null');
    return;
  }
  if (req.url === '/health') {
    res.writeHead(200).end('ok');
    return;
  }
  res.writeHead(404).end();
}).listen(port, () => {
  console.log(`signed-out API stand-in on :${String(port)}`);
});
