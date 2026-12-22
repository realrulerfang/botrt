// Запуск (Node 18+): node server.mjs
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.dirname(fileURLToPath(import.meta.url));
// Ключ Groq: задайте переменной окружения GROQ_API_KEY. Этот файл посетителям не отдаётся.
const GROQ_API_KEY=process.env.GROQ_API_KEY||'';
const PORT=process.env.PORT||3000, KEY=GROQ_API_KEY;
const MODEL=process.env.MODEL||'openai/gpt-oss-120b';

// защита ключа: 10 сообщений в минуту с адреса и 2000 в сутки на весь сайт
const hits=new Map();let day='',total=0;
function limited(req){
  const ip=req.headers['x-forwarded-for']?.split(',').pop().trim()||req.socket.remoteAddress;
  const now=Date.now(),today=new Date().toDateString();
  if(today!==day){day=today;total=0;hits.clear();}
  const recent=(hits.get(ip)||[]).filter(t=>now-t<60000);
  if(recent.length>=10||total>=2000)return true;
  recent.push(now);hits.set(ip,recent);total++;return false;
}
const TYPES={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.glb':'model/gltf-binary','.mp3':'audio/mpeg'};
const ALLOWED=['/api/bot','/api/launch','/api/projects/submit','/api/mcp'];
const SYSTEM=`You are Agent Q, a friendly assistant inside a retro TV on a website. Answer any question, briefly, in the user's language, in plain text.
If the user wants a Quadra action on Base, reply with ONLY one line "CMD: <command>" using these forms:
price X | check X | pairs | balance X | my coins | collect 0x.. | swap 0.01 ETH to QUADRA | buy $20 NVDAc + TSLAc | send 0.01 ETH to name.base.eth | launch Name $TICK with ETH 1% | free launch Name $TICK with ETH 1% fee to 0x..|treasury
Never invent an address, amount, name, ticker, pair or fee. If one is missing, ask for it. You cannot see the results of commands.`;

async function body(req){
  let s='';
  for await(const c of req){s+=c;if(s.length>1e5)throw new Error('Request too large');}
  return s;
}
const reply=(res,code,data,type='application/json')=>{res.writeHead(code,{'content-type':type});res.end(typeof data==='string'||Buffer.isBuffer(data)?data:JSON.stringify(data));};

http.createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://localhost');
    if(req.method==='POST'){
      if(!req.headers['content-type']?.startsWith('application/json'))return reply(res,415,{error:'JSON only'});
      if(url.pathname==='/ai'){
        if(!KEY)return reply(res,503,{error:'Add the Groq key in server.mjs'});
        if(limited(req))return reply(res,429,{error:'Too many messages, try again later.'});
        const {messages}=JSON.parse(await body(req));
        const clean=(Array.isArray(messages)?messages:[]).slice(-11).filter(m=>['user','assistant'].includes(m?.role)&&typeof m.content==='string').map(m=>({role:m.role,content:m.content.slice(0,2000)}));
        const r=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+KEY},body:JSON.stringify({model:MODEL,max_completion_tokens:1500,reasoning_effort:'low',messages:[{role:'system',content:SYSTEM},...clean]})});
        const d=await r.json();
        if(!r.ok)return reply(res,r.status,{error:d.error?.message||'AI error'});
        return reply(res,200,{text:d.choices[0].message.content||''});
      }
    }
    const p=url.pathname.replace(/^\/quadra/,'');
    if(url.pathname.startsWith('/quadra/')&&ALLOWED.includes(p)){
      const r=await fetch('https://quadracomputer.xyz'+p,{method:req.method,headers:{'content-type':'application/json',accept:req.headers.accept||'application/json'},body:req.method==='POST'?await body(req):undefined});
      return reply(res,r.status,await r.text(),r.headers.get('content-type')||'application/json');
    }
    const file=path.join(root,decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
    const type=TYPES[path.extname(file)];
    if(req.method!=='GET'||!type||!file.startsWith(root+path.sep))return reply(res,404,{error:'Not found'});
    reply(res,200,await readFile(file),type);
  }catch(e){reply(res,e.code==='ENOENT'?404:502,{error:e.message});}
}).listen(PORT,'0.0.0.0',()=>console.log(`Open http://localhost:${PORT}`));
