// Monkey Siege game server: relays players in the same room to each other. No accounts needed.
const http=require('http'),{WebSocketServer}=require('ws');
const fs=require('fs'),path=require('path');
// The game page is served from here too, so players connect to this same address with no sign-in.
let GAME=null;try{GAME=fs.readFileSync(path.join(__dirname,'index.html'),'utf8').replace(/<head[^>]*>/i,m=>m+'<script>window.MS_RELAY=location.origin</script>')}catch(e){}
const MAXP=20,rooms=new Map();let nid=0;
const server=http.createServer((req,res)=>{
 if(req.method==='OPTIONS'){res.writeHead(204,{'access-control-allow-origin':'*','access-control-allow-headers':'content-type'});return res.end()}
 if(req.url==='/report'&&req.method==='POST'){req.resume();res.writeHead(200,{'access-control-allow-origin':'*'});return res.end('ok')}
 if(req.url==='/status'){res.writeHead(200,{'content-type':'text/plain','access-control-allow-origin':'*'});return res.end('Monkey Siege server is running. Players: '+[...rooms.values()].reduce((a,r)=>a+r.size,0))}
 if(GAME){res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-cache'});return res.end(GAME)}
 res.writeHead(200,{'content-type':'text/plain'});res.end('Monkey Siege server is running. (index.html is missing, so the game page is not here.)');
});
const wss=new WebSocketServer({server});
function bc(room,from,o){const s=JSON.stringify(o);for(const c of room.values())if(c!==from&&c.ws.readyState===1)c.ws.send(s)}
wss.on('connection',ws=>{
 const me={ws,id:'p'+(++nid).toString(36)+Math.random().toString(36).slice(2,5),pr:{},room:null,name:null};
 ws.isAlive=true;ws.on('pong',()=>{ws.isAlive=true});
 ws.send(JSON.stringify({t:'hello',peer:me.id}));
 ws.on('message',buf=>{let j;try{j=JSON.parse(buf.toString())}catch(e){return}if(!j||typeof j!=='object')return;
  if(j.t==='join'){if(me.room)return;const name=String(j.room||'').slice(0,40);let r=rooms.get(name);if(!r){r=new Set();rooms.set(name,r)}
   if(r.size>=MAXP){ws.send(JSON.stringify({t:'full'}));return}
   me.name=name;me.room=r;const ps=[];for(const c of r)ps.push({peer:c.id,pr:c.pr});r.add(me);
   ws.send(JSON.stringify({t:'snap',peers:ps}));bc(r,me,{t:'p',peer:me.id,pr:me.pr});return}
  if(!me.room)return;
  if(j.t==='p'&&j.pr&&typeof j.pr==='object'){for(const k in j.pr){if(j.pr[k]===null)delete me.pr[k];else me.pr[k]=j.pr[k]}bc(me.room,me,{t:'p',peer:me.id,pr:j.pr})}
  else if(j.t==='e')bc(me.room,me,{t:'e',peer:me.id,topic:String(j.topic||'').slice(0,40),data:j.data});
  else if(j.t==='mk')ws.send(JSON.stringify({t:'mk',id:j.id,ok:false,err:'offline'}));
 });
 ws.on('close',()=>{if(me.room){me.room.delete(me);bc(me.room,me,{t:'l',peer:me.id});if(!me.room.size)rooms.delete(me.name)}});
 ws.on('error',()=>{});
});
setInterval(()=>{for(const ws of wss.clients){if(!ws.isAlive){ws.terminate();continue}ws.isAlive=false;try{ws.ping()}catch(e){}}},25000);
server.listen(process.env.PORT||8080,()=>console.log('listening'));
