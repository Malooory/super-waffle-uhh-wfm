// WebFishing relay: lets phones find and join each other's lobbies over the internet.
const http = require('http');
const { WebSocketServer } = require('ws');
const PORT = process.env.PORT || 10000;

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/plain' });
  res.end('wf relay ok\n');
});
const wss = new WebSocketServer({ noServer: true, maxPayload: 1 << 20 });

let nextId = 1000;
const disc = new Map();   // id -> ws   (lobby browsing)
const hosts = new Map();  // lobbyId -> { ws, joiners: Map(cid -> ws) }

function i32(n) { const b = Buffer.alloc(4); b.writeUInt32BE(n >>> 0); return b; }

server.on('upgrade', (req, sock, head) => {
  let u;
  try { u = new URL(req.url, 'http://x'); } catch (e) { sock.destroy(); return; }
  wss.handleUpgrade(req, sock, head, (ws) => route(ws, u));
});

function route(ws, u) {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('error', () => {});
  if (u.pathname === '/disc') return onDisc(ws);
  if (u.pathname === '/host') return onHost(ws, u.searchParams.get('lobby'));
  if (u.pathname === '/join') return onJoin(ws, u.searchParams.get('lobby'));
  ws.close(4400);
}

// Discovery: acts like a LAN broadcast domain.
// client -> relay: [op(1)][dest(4)][payload]  op 0 = broadcast, op 1 = directed
// relay -> client: [from(4)][payload]
function onDisc(ws) {
  const id = nextId++;
  if (process.env.DEBUG) console.log('disc connect', id);
  disc.set(id, ws);
  ws.on('message', (data, isBinary) => {
    if (!isBinary || data.length < 6) return;
    const op = data[0];
    const dest = data.readUInt32BE(1);
    if (process.env.DEBUG) console.log('disc msg from', id, 'op', op, 'dest', dest, 'len', data.length);
    const out = Buffer.concat([i32(id), data.subarray(5)]);
    if (op === 0) {
      for (const [oid, o] of disc) if (oid !== id && o.readyState === 1) o.send(out, { binary: true });
    } else if (op === 1) {
      const o = disc.get(dest);
      if (o && o.readyState === 1) o.send(out, { binary: true });
    }
  });
  ws.on('close', () => disc.delete(id));
}

// Host hub. host -> relay: [3][cid(4)][payload] to a joiner, [2][cid(4)] to kick a joiner
// relay -> host: [1][cid(4)] joiner connected, [2][cid(4)] joiner left, [3][cid(4)][payload] from a joiner
function onHost(ws, lobby) {
  if (process.env.DEBUG) console.log('host', lobby);
  if (!lobby || hosts.has(lobby)) { ws.close(4409); return; }
  const h = { ws, joiners: new Map(), sids: new Map() };
  hosts.set(lobby, h);
  ws.on('message', (data, isBinary) => {
    if (!isBinary || data.length < 5) return;
    const op = data[0];
    const cid = data.readUInt32BE(1);
    const j = h.joiners.get(cid);
    if (!j) return;
    if (op === 3 && j.readyState === 1) j.send(data.subarray(5), { binary: true });
    else if (op === 2) j.close(4000);
  });
  ws.on('close', () => {
    if (hosts.get(lobby) === h) hosts.delete(lobby);
    for (const j of h.joiners.values()) j.close(4001);
  });
}

function onJoin(ws, lobby) {
  if (process.env.DEBUG) console.log('join', lobby);
  const h = hosts.get(lobby);
  if (!h || h.ws.readyState !== 1 || h.joiners.size >= 40) { ws.close(4404); return; }
  const cid = nextId++;
  h.joiners.set(cid, ws);
  let mySid = null;
  h.ws.send(Buffer.concat([Buffer.from([1]), i32(cid)]), { binary: true });
  ws.on('message', (data, isBinary) => {
    if (!isBinary || h.ws.readyState !== 1) return;
    // op 5: register my steam id.  op 4: forward straight to another player (skips the host)
    if (data[0] === 5 && data.length >= 9) {
      mySid = data.subarray(1, 9).toString('hex');
      h.sids.set(mySid, ws);
      return;
    }
    if (data[0] === 4 && data.length > 9) {
      const dest = h.sids.get(data.subarray(1, 9).toString('hex'));
      if (dest && dest.readyState === 1) dest.send(data.subarray(9), { binary: true });
      return;
    }
    h.ws.send(Buffer.concat([Buffer.from([3]), i32(cid), data]), { binary: true });
  });
  ws.on('close', () => {
    if (mySid && h.sids.get(mySid) === ws) h.sids.delete(mySid);
    h.joiners.delete(cid);
    if (h.ws.readyState === 1) h.ws.send(Buffer.concat([Buffer.from([2]), i32(cid)]), { binary: true });
  });
}

setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) { ws.terminate(); continue; }
    ws.isAlive = false;
    try { ws.ping(); } catch (e) {}
  }
}, 25000);

server.listen(PORT, () => console.log('wf relay listening on', PORT));
