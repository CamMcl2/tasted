// The app now talks to Supabase directly, and barcode lookups run in
// supabase/functions/barcode-lookup. This only answers Railway's health check until the service is
// switched off. It holds no keys and touches no data.
import { createServer } from 'node:http';

const PORT = Number(process.env.PORT) || 3001;
createServer((req, res) => {
  const ok = req.url === '/' || req.url === '/health';
  res.writeHead(ok ? 200 : 410, { 'content-type': 'application/json' });
  res.end(JSON.stringify(ok ? { status: 'ok' } : { error: 'This API has moved. Please refresh the app.' }));
}).listen(PORT, '0.0.0.0', () => console.log(`Listening on ${PORT}`));
