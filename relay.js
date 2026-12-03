// WebFishing relay: lets phones find and join each other's lobbies over the internet.
const http = require('http');
const { WebSocketServer } = require('ws');
const PORT = process.env.PORT || 10000;

const STARTED = Date.now();
const PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>WEBFISHING Server Status</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@400;600;700&display=swap" rel="stylesheet">
<style>
:root{--cream:#ffeed5;--tan:#d5aa73;--brown:#6a4420;--navy:#101c31;--green:#6fbf73;--red:#d9604c}
*{box-sizing:border-box}
html,body{margin:0;min-height:100%}
body{font-family:'Fredoka','Trebuchet MS',system-ui,sans-serif;color:var(--cream);
 background:linear-gradient(180deg,#1b3a5c 0%,#16304f 45%,#101c31 100%);display:flex;justify-content:center;padding:28px 16px 48px}
.wrap{width:100%;max-width:520px}
h1{margin:0 0 4px;text-align:center;font-size:2.1rem;letter-spacing:.04em;color:var(--cream);text-shadow:0 4px 0 var(--brown)}
.sub{text-align:center;color:var(--tan);margin:0 0 22px}
.panel{background:var(--cream);color:var(--brown);border-radius:20px;border-bottom:6px solid var(--brown);padding:18px 20px;margin-bottom:16px}
.panel.tan{background:var(--tan)}
.row{display:flex;gap:12px}
.stat{flex:1;text-align:center}
.stat b{display:block;font-size:2.6rem;line-height:1.05}
.stat span{font-size:.95rem;font-weight:600;opacity:.85}
.status{display:flex;align-items:center;justify-content:center;gap:10px;font-weight:700;font-size:1.15rem}
.dot{width:14px;height:14px;border-radius:50%;background:var(--green);box-shadow:0 0 0 4px rgba(111,191,115,.3)}
.dot.off{background:var(--red);box-shadow:0 0 0 4px rgba(217,96,76,.3)}
h2{margin:0 0 10px;font-size:1.1rem}
.lobby{display:flex;justify-content:space-between;align-items:center;background:var(--cream);color:var(--brown);border-radius:14px;border-bottom:4px solid var(--brown);padding:10px 14px;margin-bottom:8px;font-weight:600}
.empty{opacity:.8;text-align:center;padding:6px 0}
.foot{text-align:center;color:var(--tan);font-size:.85rem;margin-top:18px}
</style></head><body><div class="wrap">
<h1>WEBFISHING</h1><p class="sub">Server status</p>
<div class="panel"><div class="status"><span class="dot" id="dot"></span><span id="st">Checking...</span></div></div>
<div class="panel"><div class="row">
<div class="stat"><b id="servers">-</b><span>Servers up</span></div>
<div class="stat"><b id="players">-</b><span>Players in servers</span></div>
</div></div>
<div class="panel tan"><h2>Open servers</h2><div id="list"><div class="empty">Loading...</div></div></div>
<div class="foot" id="foot"></div>
</div>
<script>
async function tick(){
 try{
  const r=await fetch('/stats',{cache:'no-store'});const d=await r.json();
  document.getElementById('dot').className='dot';
  document.getElementById('st').textContent='Online';
  document.getElementById('servers').textContent=d.servers;
  document.getElementById('players').textContent=d.players;
  const l=document.getElementById('list');
  if(!d.lobbies.length){l.innerHTML='<div class="empty">No servers right now</div>';}
  else{l.innerHTML=d.lobbies.map((n,i)=>'<div class="lobby"><span>Server '+(i+1)+'</span><span>'+n+(n===1?' player':' players')+'</span></div>').join('');}
  document.getElementById('foot').textContent='Updates every 5 seconds';
 }catch(e){
  document.getElementById('dot').className='dot off';
  document.getElementById('st').textContent='Waking up... try again in a minute';
 }
}
tick();setInterval(tick,5000);
</script></body></html>`;

function stats() {
  const lobbies = [];
  for (const h of hosts.values()) lobbies.push(1 + h.joiners.size);
  lobbies.sort((a, b) => b - a);
  return { servers: lobbies.length, players: lobbies.reduce((a, b) => a + b, 0), lobbies, uptime: Math.floor((Date.now() - STARTED) / 1000) };
}

const server = http.createServer((req, res) => {
  const path = (req.url || '/').split('?')[0];
  if (path === '/stats') {
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', 'access-control-allow-origin': '*' });
    res.end(JSON.stringify(stats()));
  } else if (path === '/') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(PAGE);
  } else {
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.end('wf relay ok\n');
  }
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
