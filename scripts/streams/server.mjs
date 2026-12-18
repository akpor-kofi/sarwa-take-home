import { DurableStreamTestServer } from '@durable-streams/server';

const server = new DurableStreamTestServer({
  host: '0.0.0.0', port: 4437, dataDir: '/var/lib/streams',
});
await server.start();
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, async () => { await server.stop(); });
}
