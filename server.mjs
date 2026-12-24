// Автономный запуск на Node.js. Для размещения нужен постоянный каталог DATA_DIR.
import './scripts/build.mjs';
import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes, scrypt, timingSafeEqual, createHash} from 'node:crypto';
import {promisify} from 'node:util';
import {mkdirSync,readFileSync,readdirSync} from 'node:fs';
import {readFile,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
const app=(await import('./dist/server/index.js')).default;
const dir=process.env.DATA_DIR||'data';
mkdirSync(join(dir,'photos'),{recursive:true});
const sql=new DatabaseSync(join(dir,'kadr.db'));
sql.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS migrations(name TEXT PRIMARY KEY);');
for(const name of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort()){
 if(sql.prepare('SELECT 1 FROM migrations WHERE name=?').get(name))continue;
 sql.exec('BEGIN');sql.exec(readFileSync(join('drizzle',name),'utf8'));
 sql.prepare('INSERT INTO migrations VALUES(?)').run(name);sql.exec('COMMIT');
}
sql.exec('CREATE TABLE IF NOT EXISTS accounts(login TEXT PRIMARY KEY,salt TEXT, hash BLOB); CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, login TEXT, expires INTEGER);');
const env={accounts:true,DB:{
 prepare(query){
  const stmt=sql.prepare(query);let args=[];
  return {bind(...values){args=values;return this},first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>stmt.run(...args)};
 },
 batch(queries){sql.exec('BEGIN');try{queries.forEach(q=>q.run());sql.exec('COMMIT')}catch(e){sql.exec('ROLLBACK');throw e}}
},BUCKET:{
 put:(id,b)=>writeFile(join(dir,'photos',id),b),
 get:async id=>readFile(join(dir,'photos',id)).then(body=>({body})).catch(()=>null),
 delete:id=>rm(join(dir,'photos',id),{force:true})
}};
const random=()=>randomBytes(32).toString('hex');
const digest=s=>createHash('sha256').update(s).digest('hex');
const hash=(pw,salt)=>promisify(scrypt)(pw,salt,64,{N:32768,r:8,p:3,maxmem:64*1024*1024});
const error=(message,status=400)=>Response.json({error:message},{status});
const attempts=new Map();
setInterval(()=>{attempts.clear();sql.prepare('DELETE FROM sessions WHERE expires<?').run(Date.now())},60000).unref();
async function account(req,path,old,ip){
 const secure=req.url.startsWith('https:')?'; Secure':'';
 const reply=(value,ttl)=>Response.json({ok:true},{headers:{'Set-Cookie':'kadr='+value+'; HttpOnly; SameSite=Lax; Path=/; Max-Age='+ttl+secure,'Cache-Control':'no-store'}});
 if(path==='/api/logout'){sql.prepare('DELETE FROM sessions WHERE token=?').run(old);return reply('',0)}
 const tries=attempts.get(ip)||0;
 if(tries>=30)return error('Много попыток. Подождите минуту.',429);
 attempts.set(ip,tries+1);
 const data=await req.json(),login=String(data.login||'').trim().toLowerCase(),pw=data.password;
 if(!/^[a-z0-9_]{3,30}$/.test(login)||typeof pw!=='string'||pw.length<8||pw.length>128)return error('Логин от 3 до 30 символов (a–z, 0–9, _), пароль от 8 до 128 символов.');
 const user=sql.prepare('SELECT * FROM accounts WHERE login=?').get(login);
 if(path==='/api/register'){
  const salt=random(),result=await hash(pw,salt);
  if(!sql.prepare('INSERT OR IGNORE INTO accounts VALUES(?,?,?)').run(login,salt,result).changes)return error('Логин уже занят');
 }else{
  const result=await hash(pw,user?.salt||random());
  if(!user||!timingSafeEqual(result,user.hash))return error('Неверный логин или пароль',401);
 }
 const token=random();sql.prepare('DELETE FROM sessions WHERE token=?').run(old);
 sql.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(token),login,Date.now()+604800000);
 return reply(token,604800);
}
const port=Number(process.env.PORT||3080),host=process.env.HOST||'127.0.0.1';
const publicUrl=process.env.PUBLIC_URL||process.env.RENDER_EXTERNAL_URL;
const configured=publicUrl?new URL(publicUrl).origin:null;
async function handle(input){
 const origin=configured||('http://'+input.headers.host);
 const url=new URL(input.url,origin);
 if(url.origin!==origin)return error('Неверный адрес');
 if(url.pathname==='/healthz' && input.method==='GET'){
  try{
   sql.prepare('SELECT id FROM profiles LIMIT 1').get();
   return Response.json({status:'ok'},{headers:{'Cache-Control':'no-store'}});
  }catch{return error('Сервис временно недоступен',503)}
 }
 const headers=new Headers(input.headers);
 headers.delete('oai-authenticated-user-id');
 if(input.method==='POST'&&(headers.get('origin')!==origin||headers.get('x-kadr')!=='1'))return error('Запрос отклонён',403);
 if(!['GET','HEAD','POST'].includes(input.method))return error('Метод недоступен',405);
 const old=digest((headers.get('cookie')||'').match(/(?:^|; *)kadr=([a-f0-9]{64})/)?.[1]||'');
 const session=sql.prepare('SELECT login FROM sessions WHERE token=? AND expires>?').get(old,Date.now());
 if(session)headers.set('oai-authenticated-user-id','node:'+session.login);
 let length=0;const buffers=[];
 for await(const buf of input){length+=buf.length;if(length>3500000)return error('Слишком большой файл',413);buffers.push(buf)}
 const req=new Request(url,{method:input.method,headers,body:length?Buffer.concat(buffers):undefined});
 if(input.method==='POST'&&['/api/register','/api/login','/api/logout'].includes(url.pathname))return account(req,url.pathname,old,input.socket.remoteAddress);
 return app.fetch(req,env);
}
createServer(async(input,res)=>{
 try{
  const reply=await handle(input);
  res.writeHead(reply.status,Object.fromEntries(reply.headers));
  res.end(Buffer.from(await reply.arrayBuffer()));
 }catch(e){if(!res.headersSent)res.writeHead(400,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Не удалось обработать запрос'}))}
}).listen(port,host,()=>console.log('Кадр — '+(configured||'http://'+host+':'+port)));
