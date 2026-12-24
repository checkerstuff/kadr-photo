// Один API для облачного и автономного вариантов приложения.
const json=(value,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
function check(ok,message='Проверьте введённые данные',status=400){
 if(!ok) throw json({error:message},status);
}
const uid=()=>crypto.randomUUID();
const field=(s,max,required=false)=>{
 check(typeof s==='string' && s.length<=max && (!required || s.trim().length));
 return s.trim();
};
async function api(req,env,path){
 const db=env.DB;
 const q=(sql,...args)=>args.length?db.prepare(sql).bind(...args):db.prepare(sql);
 const rows=async(...args)=>(await q(...args).all()).results;
 const one=async(...args)=>q(...args).first();
 const key=req.headers.get('oai-authenticated-user-id');
 // В публичный профиль не попадают почта и идентификатор поставщика входа.
 const me=key?'u'+Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key))),v=>v.toString(16).padStart(2,'0')).join('').slice(0,32):null;
 if(path==='/api/feed' && req.method==='GET'){
  const [profiles,posts,stats,mine]=await Promise.all([
   rows('SELECT * FROM profiles'),rows('SELECT * FROM posts ORDER BY created DESC LIMIT 300'),
   rows("SELECT target,kind,count(*) AS n FROM reactions WHERE kind!='save' GROUP BY target,kind"),
   me?rows('SELECT kind,target FROM reactions WHERE person=?',me):[]
  ]);
  const comments=await rows('SELECT * FROM comments WHERE post IN (SELECT id FROM posts ORDER BY created DESC LIMIT 300) OR post LIKE ? ORDER BY created','photo%');
  return json({me,accounts:!!env.accounts,profiles:[...authors,...profiles],posts:[...posts,...examples],comments:[...discussions,...comments],stats,mine});
 }
 check(me,'Необходимо войти',401);
 check(req.method==='POST' && req.headers.get('X-Kadr')==='1' && req.headers.get('Origin')===new URL(req.url).origin,'Запрос отклонён',403);
 const profile=await one('SELECT * FROM profiles WHERE id=?',me);
 if(path==='/api/profile'){
  const {name,bio}=await req.json();
  await q('INSERT INTO profiles(id,name,bio) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,bio=excluded.bio',me,field(name,36,true),field(bio,160)).run();
  return json({ok:true});
 }
 check(profile,'Сначала создайте профиль');
 const bucket=env.BUCKET;
 if(path==='/api/post'||path==='/api/avatar'){
  check(Number(req.headers.get('content-length')||0)<3500000,'Слишком большой файл');
  const data=await req.formData(), file=data.get('image'),id=uid();
  check(file && file.type==='image/jpeg' && file.size<=3200000 && file.size>10,'Выберите JPEG до 3 МБ');
  const bytes=new Uint8Array(await file.arrayBuffer());
  check(bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes.at(-2)===255&&bytes.at(-1)===217,'Неверный формат');
  const avatar=path.endsWith('avatar');
  const stmt=avatar?q('UPDATE profiles SET avatar=? WHERE id=?',id,me):q('INSERT INTO posts VALUES(?,?,?,?,?)',id,me,field(data.get('caption'),1000),field(data.get('place'),70),Date.now());
  await bucket.put(id,bytes);
  try{await stmt.run()}catch(e){await bucket.delete(id);throw e}
  if(avatar && profile.avatar) await bucket.delete(profile.avatar);
  return json({id});
 }
 const {id,kind,active,body}=await req.json();
 check(typeof id==='string'&&id.length<=40);
 if(path==='/api/remove-comment'){
  await q('DELETE FROM comments WHERE id=? AND author=?',id,me).run();
  return json({ok:true});
 }
 const follow=kind==='follow'&&path==='/api/react';
 const target=follow?authors.find(p=>p.id===id)||await one('SELECT id FROM profiles WHERE id=?',id):
 examples.find(p=>p.id===id)||await one('SELECT * FROM posts WHERE id=?',id);
 check(target && id!==me,'Запись не найдена',404);
 if(path==='/api/react'){
  check(['like','save','follow'].includes(kind)&&typeof active==='boolean');
  await q(active?'INSERT OR IGNORE INTO reactions VALUES(?,?,?)':'DELETE FROM reactions WHERE person=? AND kind=? AND target=?',me,kind,id).run();
 }else if(path==='/api/comment'){
  await q('INSERT INTO comments VALUES(?,?,?,?,?)',uid(),me,id,field(body,500,true),Date.now()).run();
 }else if(path==='/api/delete'){
  check(target.author===me,'Удалить публикацию может только автор',403);
  await db.batch([q('DELETE FROM reactions WHERE target=?',id),q('DELETE FROM comments WHERE post=?',id),q('DELETE FROM posts WHERE id=? AND author=?',id,me)]);
  await bucket.delete(id);
 }else throw json({error:'Нет такого адреса'},404);
 return json({ok:true});
}
export default {async fetch(req,env){
 try{
  const path=new URL(req.url).pathname;
  if(path.startsWith('/api/'))return await api(req,env,path);
  if(/^\/img\/[a-z0-9-]+$/.test(path)){
   const id=path.slice(5),demo=Object.hasOwn(images,id);
   const img=demo?Uint8Array.from(atob(images[id]),x=>x.charCodeAt(0)):(await env.BUCKET.get(id))?.body;
   if(!img)return new Response('Нет фото',{status:404});
   return new Response(img,{headers:{'Content-Type':demo?'image/webp':'image/jpeg','X-Content-Type-Options':'nosniff','Cache-Control':demo?'public,max-age=604800':'private,max-age=60'}});
  }
  if(!Object.hasOwn(pages,path))return new Response('Нет страницы',{status:404});
  const [type,body]=pages[path];
  return new Response(body,{headers:{'Content-Type':type+'; charset=utf-8','Content-Security-Policy':"default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'; object-src 'none'; base-uri 'none'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'same-origin'}});
 }catch(e){if(e instanceof Response)return e;if(e instanceof SyntaxError||e instanceof TypeError)return json({error:'Некорректный запрос'},400);console.error(e.message);return json({error:'Ошибка сервера'},500)}
}};
