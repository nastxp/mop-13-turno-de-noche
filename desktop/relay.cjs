// La alternativa HTTP usa el mismo origen mop://game. No admite direcciones, cookies
// ni cabeceras elegidas por el cliente. Los WebSockets van al servidor directamente.
function createRelay(base, requestServer = fetch) {
  const origin = new URL(base);
  if (
    origin.href !== origin.origin + '/' ||
    (origin.protocol !== 'https:' && !(origin.hostname === '127.0.0.1' && origin.protocol === 'http:'))
  )
    throw Error('Origen de multijugador no válido.');
  const ws = new URL('/mp', origin);
  ws.protocol = origin.protocol === 'https:' ? 'wss:' : 'ws:';
  async function relay(request) {
    const match = /^mop:\/\/game\/mp\/(open|ice|send|recv|close|adviser)(\?sid=[0-9a-f]{24})?$/.exec(request.url);
    if (!match) return new Response(null, { status: 404 });
    const [, op, query] = match;
    const method = op === 'recv' || op === 'ice' ? 'GET' : 'POST';
    if (method !== request.method || Boolean(query) !== ['recv', 'send', 'close'].includes(op))
      return new Response(null, { status: 400 });
    try {
      const body = op === 'send' || op === 'adviser' ? await request.text() : undefined;
      if (op === 'adviser' && (!body || Buffer.byteLength(body)>4096)) return new Response(null, { status: 413 });
      if (body && Buffer.byteLength(body) > 4 * 1024 * 1024) return new Response(null, { status: 413 });
      const result = await requestServer(new URL('/mp/' + op + (query || ''), origin), {
        method,
        body,
        redirect: 'error',
        credentials: 'omit',
        headers: body ? { 'Content-Type': 'application/json' } : {},
        signal: AbortSignal.timeout(op === 'recv' ? 32000 : 8000),
      });
      if (!result.ok || !result.headers.get('content-type')?.startsWith('application/json')) {
        await result.body?.cancel();
        return new Response(null, { status: result.status === 410 ? 410 : 502 });
      }
      return new Response(result.body, {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    } catch {
      return new Response(null, { status: 503 });
    }
  }
  return { ws: ws.origin, relay };
}
module.exports = { createRelay };
