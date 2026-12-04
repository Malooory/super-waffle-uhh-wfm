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
<div class="panel"><a href="/voice" style="color:#6a4420;font-weight:700;text-decoration:none;display:block;text-align:center">Open voice chat</a></div>\n<div class="foot" id="foot"></div>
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


const VOICE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>WEBFISHING Voice Chat</title>
<link href="https://fonts.googleapis.com/css2?family=Fredoka:wght@400;600;700&display=swap" rel="stylesheet">
<style>
:root{--cream:#ffeed5;--tan:#d5aa73;--brown:#6a4420;--green:#6fbf73;--red:#d9604c}
*{box-sizing:border-box}
html,body{margin:0;min-height:100%}
body{font-family:'Fredoka','Trebuchet MS',system-ui,sans-serif;color:var(--cream);background:linear-gradient(180deg,#1b3a5c 0%,#16304f 45%,#101c31 100%);display:flex;justify-content:center;padding:24px 14px 48px}
.wrap{width:100%;max-width:520px}
h1{margin:0 0 4px;text-align:center;font-size:1.9rem;letter-spacing:.04em;text-shadow:0 4px 0 var(--brown)}
.sub{text-align:center;color:var(--tan);margin:0 0 18px;font-size:.95rem}
.panel{background:var(--cream);color:var(--brown);border-radius:20px;border-bottom:6px solid var(--brown);padding:16px 18px;margin-bottom:14px}
.panel.tan{background:var(--tan)}
label{display:block;font-weight:600;margin:0 0 4px;font-size:.9rem}
input[type=text]{width:100%;padding:11px 14px;border-radius:14px;border:3px solid var(--tan);background:#fff8ec;color:var(--brown);font:inherit;font-size:1.05rem;margin-bottom:10px}
button{font:inherit;font-weight:700;font-size:1.1rem;border:0;border-radius:20px;padding:13px 18px;cursor:pointer;background:var(--tan);color:var(--brown);border-bottom:6px solid var(--brown);width:100%}
button:active{transform:translateY(3px);border-bottom-width:3px}
button.on{background:var(--green)}
button.off{background:var(--red);color:var(--cream)}
.hide{display:none}
.peer{display:flex;align-items:center;gap:10px;background:var(--cream);color:var(--brown);border-radius:14px;border-bottom:4px solid var(--brown);padding:9px 12px;margin-bottom:8px;font-weight:600}
.peer .dot{width:14px;height:14px;border-radius:50%;background:#b9a98c;flex:none}
.peer.talk .dot{background:var(--green);box-shadow:0 0 0 4px rgba(111,191,115,.35)}
.peer .nm{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.peer input[type=range]{width:90px}
.msg{text-align:center;color:var(--tan);font-size:.9rem;margin-top:6px;min-height:1.2em}
.tip{font-size:.85rem;opacity:.85;margin-top:8px}
</style></head><body><div class="wrap">
<h1>WEBFISHING</h1><p class="sub">Voice chat</p>
<div class="panel" id="joinp">
<label>Your name</label><input type="text" id="name" maxlength="20" placeholder="Name">
<label>Room code (everyone uses the same one)</label><input type="text" id="room" maxlength="24" placeholder="e.g. fishers">
<button id="join">Join voice chat</button>
<div class="tip">Keep this page open while you play. Use split screen or a pop-up window so it stays active, otherwise your phone may mute the mic.</div>
</div>
<div class="panel hide" id="callp">
<button id="mic" class="on">Mic is ON (tap to mute)</button>
<div class="msg" id="status"></div>
</div>
<div class="panel tan hide" id="peersp"><label>In this room</label><div id="peers"></div></div>
<div class="msg" id="err"></div>
</div>
<script>
const ICE={iceServers:[{urls:'stun:stun.l.google.com:19302'},{urls:'stun:stun1.l.google.com:19302'}]};
let ws,myId=null,stream=null,muted=false;const peers=new Map();let actx=null;
const $=id=>document.getElementById(id);
$('name').value=localStorage.getItem('wfv_name')||'';
$('room').value=localStorage.getItem('wfv_room')||'';
function addPeerUI(id,name){
 let el=document.getElementById('p'+id);
 if(!el){el=document.createElement('div');el.className='peer';el.id='p'+id;
  el.innerHTML='<span class="dot"></span><span class="nm"></span><input type="range" min="0" max="100" value="100">';
  $('peers').appendChild(el);
  el.querySelector('input').oninput=e=>{const p=peers.get(id);if(p&&p.audio)p.audio.volume=e.target.value/100;};}
 el.querySelector('.nm').textContent=name||('Player '+id);
}
function watch(id,ms){
 try{
  const src=actx.createMediaStreamSource(ms);const an=actx.createAnalyser();an.fftSize=256;src.connect(an);
  const buf=new Uint8Array(an.frequencyBinCount);
  setInterval(()=>{an.getByteFrequencyData(buf);let m=0;for(const v of buf)m=Math.max(m,v);
   const el=id===myId?document.getElementById('pme'):document.getElementById('p'+id);
   if(el)el.classList.toggle('talk',m>60&&!(id===myId&&muted));},150);
 }catch(e){}
}
function makePeer(id,name,initiator){
 addPeerUI(id,name);
 const pc=new RTCPeerConnection(ICE);const p={pc,audio:null,name};peers.set(id,p);
 stream.getTracks().forEach(t=>pc.addTrack(t,stream));
 pc.onicecandidate=e=>{if(e.candidate)ws.send(JSON.stringify({t:'sig',to:id,data:{ice:e.candidate}}));};
 pc.ontrack=e=>{
  if(!p.audio){const a=document.createElement('audio');a.autoplay=true;a.playsInline=true;a.srcObject=e.streams[0];document.body.appendChild(a);p.audio=a;watch(id,e.streams[0]);}
 };
 pc.onconnectionstatechange=()=>{ if(pc.connectionState==='failed'){ $('err').textContent='Could not connect to '+(name||id)+'. Their network may block direct voice.'; } };
 if(initiator){
  pc.createOffer().then(o=>pc.setLocalDescription(o)).then(()=>ws.send(JSON.stringify({t:'sig',to:id,data:{sdp:pc.localDescription}})));
 }
 return p;
}
async function onSig(from,data){
 let p=peers.get(from);
 if(!p)p=makePeer(from,null,false);
 const pc=p.pc;
 if(data.sdp){
  await pc.setRemoteDescription(data.sdp);
  if(data.sdp.type==='offer'){const a=await pc.createAnswer();await pc.setLocalDescription(a);ws.send(JSON.stringify({t:'sig',to:from,data:{sdp:pc.localDescription}}));}
 } else if(data.ice){ try{await pc.addIceCandidate(data.ice);}catch(e){} }
}
function leave(id){const p=peers.get(id);if(p){p.pc.close();if(p.audio)p.audio.remove();peers.delete(id);}const el=document.getElementById('p'+id);if(el)el.remove();}
$('join').onclick=async()=>{
 const name=$('name').value.trim()||'Player';const room=$('room').value.trim().toLowerCase();
 if(!room){$('err').textContent='Enter a room code.';return;}
 localStorage.setItem('wfv_name',name);localStorage.setItem('wfv_room',room);
 $('err').textContent='';
 try{stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false});}
 catch(e){$('err').textContent='Microphone blocked. Allow the mic for this page and try again.';return;}
 actx=new (window.AudioContext||window.webkitAudioContext)();
 const proto=location.protocol==='https:'?'wss':'ws';
 ws=new WebSocket(proto+'://'+location.host+'/vsig?room='+encodeURIComponent(room)+'&name='+encodeURIComponent(name));
 ws.onopen=()=>{$('joinp').classList.add('hide');$('callp').classList.remove('hide');$('peersp').classList.remove('hide');$('status').textContent='Connected to room "'+room+'"';};
 ws.onmessage=async ev=>{
  const m=JSON.parse(ev.data);
  if(m.t==='welcome'){
   myId=m.id;
   const me=document.createElement('div');me.className='peer';me.id='pme';me.innerHTML='<span class="dot"></span><span class="nm"></span>';me.querySelector('.nm').textContent=name+' (you)';$('peers').appendChild(me);watch(myId,stream);
   m.peers.forEach(pr=>makePeer(pr.id,pr.name,true));
  } else if(m.t==='join'){ addPeerUI(m.id,m.name); }
  else if(m.t==='sig'){ onSig(m.from,m.data); }
  else if(m.t==='leave'){ leave(m.id); }
  else if(m.t==='full'){ $('err').textContent='This room is full (8 people).'; }
 };
 ws.onclose=()=>{$('status').textContent='Disconnected. Reload the page to rejoin.';};
};
$('mic').onclick=()=>{
 muted=!muted;stream.getAudioTracks().forEach(t=>t.enabled=!muted);
 const b=$('mic');b.className=muted?'off':'on';b.textContent=muted?'Mic is OFF (tap to unmute)':'Mic is ON (tap to mute)';
};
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
  } else if (path === '/voice') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(VOICE);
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


// Voice chat signalling: only passes connection setup messages. The voice itself goes directly between phones.
const rooms = new Map(); // room -> Map(id -> { ws, name })
function onVoice(ws, room, name) {
  room = String(room || '').slice(0, 24).toLowerCase();
  name = String(name || 'Player').slice(0, 20);
  if (!room) { ws.close(4400); return; }
  let r = rooms.get(room);
  if (!r) { r = new Map(); rooms.set(room, r); }
  if (r.size >= 8) { ws.send(JSON.stringify({ t: 'full' })); ws.close(4403); return; }
  const id = nextId++;
  const peers = [];
  for (const [pid, p] of r) peers.push({ id: pid, name: p.name });
  r.set(id, { ws, name });
  ws.send(JSON.stringify({ t: 'welcome', id, peers }));
  for (const [pid, p] of r) if (pid !== id && p.ws.readyState === 1) p.ws.send(JSON.stringify({ t: 'join', id, name }));
  ws.on('message', (data, isBinary) => {
    if (isBinary || data.length > 20000) return;
    let m; try { m = JSON.parse(data.toString()); } catch (e) { return; }
    if (m.t === 'sig') {
      const to = r.get(m.to);
      if (to && to.ws.readyState === 1) to.ws.send(JSON.stringify({ t: 'sig', from: id, data: m.data }));
    }
  });
  ws.on('close', () => {
    r.delete(id);
    for (const p of r.values()) if (p.ws.readyState === 1) p.ws.send(JSON.stringify({ t: 'leave', id }));
    if (r.size === 0) rooms.delete(room);
  });
}

function route(ws, u) {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('error', () => {});
  if (u.pathname === '/vsig') return onVoice(ws, u.searchParams.get('room'), u.searchParams.get('name'));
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
