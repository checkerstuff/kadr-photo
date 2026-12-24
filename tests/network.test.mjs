import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';

test('Фотосеть — два пользователя и гость',async t=>{
 const dir=await fs.mkdtemp(join(tmpdir(),'kadr-test-'));
 const port=34000+Math.floor(Math.random()*10000),origin='http://127.0.0.1:'+port;
 let server;
 async function start(){
  server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port),HOST:'127.0.0.1',PUBLIC_URL:origin,DATA_DIR:dir},stdio:['ignore','pipe','inherit']});
  for(let i=0;i<30;i++){
   if(server.exitCode!==null)throw Error('Сервер остановлен');
   if(await fetch(origin,{signal:AbortSignal.timeout(600)}).then(r=>r.ok).catch(()=>false))return;
   await delay(100);
  }
  throw Error('Превышено время запуска');
 }
 async function stop(){if(server?.exitCode===null){const done=once(server,'exit');server.kill();await done}}
 t.after(async()=>{await stop();await fs.rm(dir,{recursive:true,force:true})});
 await start();
 function client(){
  let cookie='';
  return async(path='feed',obj,status=200,extra={})=>{
   const form=obj instanceof FormData;
   const r=await fetch(origin+'/api/'+path,{method:obj?'POST':'GET',headers:{cookie,origin,'X-Kadr':'1',...(!form?{'content-type':'application/json'}:{}),...extra},body:obj?(form?obj:JSON.stringify(obj)):undefined});
   if(r.headers.has('set-cookie'))cookie=r.headers.get('set-cookie').split(';')[0];
   const data=await r.json();assert.equal(r.status,status,path+' '+JSON.stringify(data).slice(0,120));return data;
  }
 }
 const a=client(),b=client(),anon=client(),user={login:'one',password:'Example-6789'};
 await t.test('Лента, стили и демонстрационные снимки',async()=>{
  assert.deepEqual(await (await fetch(origin+'/healthz')).json(),{status:'ok'});
  assert.equal((await anon()).posts.length,6);
  for(const path of ['/','/app.js','/style.css','/icon.svg','/img/photo0','/img/face1'])assert.equal((await fetch(origin+path)).status,200);
  await anon('profile',{name:'Test',bio:''},401,{'oai-authenticated-user-id':'spoof'});
 });
 await t.test('Регистрация и уникальность логина',async()=>{
  await a('register',user);
  await b('register',user,400);
  await b('register',{...user,login:'two'});
  await a('profile',{name:'Фотограф',bio:'Тест'});
  await b('profile',{name:'Читатель',bio:''});
 });
 const author=(await a()).me;
 let id;
 await t.test('Публикация и проверка содержимого файла',async()=>{
  const fd=new FormData();fd.set('caption','Мой пост #тест');fd.set('place','Тула');
  fd.set('image',new Blob(['abc'],{type:'image/jpeg'}),'bad.jpg');
  await a('post',fd,400);
  const jpg=await fs.readFile('tests/sample.jpg');
  fd.set('image',new Blob([jpg],{type:'image/jpeg'}),'test.jpg');
  id=(await a('post',fd)).id;
  assert.deepEqual(Buffer.from(await (await fetch(origin+'/img/'+id)).arrayBuffer()),jpg);
 });
 await t.test('Подписки, реакции, приватные закладки и запрет удаления чужой записи',async()=>{
  await b('react',{kind:'follow',id:author,active:true});
  for(const kind of ['like','save','like'])await b('react',{id,kind,active:true});
  await b('comment',{id,body:'Отлично!'});
  await b('delete',{id},403);
  await b('comment',{id,body:'x'},403,{origin:'https://example.com'});
  const feed=await a();
  assert.equal(feed.stats.find(x=>x.target===id&&x.kind==='like').n,1);
  assert.ok(!feed.stats.some(x=>x.kind==='save'));
  assert.equal(feed.comments.at(-1).body,'Отлично!');
  assert.equal((await b()).mine.length,3);
 });
 await t.test('Данные и сессия сохраняются при перезапуске',async()=>{
  await stop();await start();
  assert.equal((await a()).posts[0].id,id);
  await a('logout',{});assert.equal((await a()).me,null);
  await a('login',{...user,password:'bad-pass'},401);
  await a('login',user);
 });
 await t.test('Удаление фотографии и привязанных реакций',async()=>{
  await a('delete',{id});
  assert.equal((await fetch(origin+'/img/'+id)).status,404);
  assert.equal((await b()).mine.length,1);
  assert.equal((await anon()).posts.length,6);
 });
});
