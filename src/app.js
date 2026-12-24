const $=s=>document.querySelector(s),modal=$('#modal');
let db,me,people,mode='all',timer,dialogId=null,busy=false;
const icons={
 home:'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z',
 search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5',
 compass:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM16.3 7.7l-2.7 5.9-5.9 2.7 2.7-5.9Z',
 save:'M6 3h12a1 1 0 0 1 1 1v17l-7-5-7 5V4a1 1 0 0 1 1-1Z',
 user:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 21a8 7 0 0 1 16 0',
 plus:'M12 5v14M5 12h14',heart:'M20 5.8a5.5 5.5 0 0 0-8 .4 5.5 5.5 0 0 0-8-.4c-4.1 4.1-.3 9.2 8 15 8.3-5.8 12.1-10.9 8-15Z',
 comment:'M21 11.6a9 9 0 0 1-12.6 8.3L3 21l1.3-5.1A9 9 0 1 1 21 11.6Z',
 share:'M21.5 2.5 2.8 10.2 10.5 13.5 14 21.3 21.5 2.5ZM10.5 13.5l11-11',
 close:'M6 6l12 12M6 18 18 6',more:'M5 12h.2M12 12h.2M19 12h.2',
 photo:'M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 17l5-5 4 4 4-5 5 5M10 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
 logout:'M10 4H4v16h6M9 12h12m-5-5 5 5-5 5',login:'M14 4h6v16h-6M3 12h12m-5-5 5 5-5 5'
};
const icon=n=>`<svg class="i" width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${n==='more'?3.2:1.85}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[n]}"/></svg>`;
const esc=s=>String(s??'').replace(/[&<>"']/g,x=>'&#'+x.charCodeAt(0)+';');
const tags=s=>[...s.matchAll(/#[\p{L}\d_]+/gu)].map(m=>m[0].toLowerCase());
const tagLink=t=>`<a class="tag" href="#tag/${encodeURIComponent(t.slice(1))}">${esc(t)}</a>`;
const caption=s=>s.split(/(#[\p{L}\d_]+)/gu).map((part,i)=>i%2?tagLink(part):esc(part)).join('');
const act=(action,id,label,symbol='',cls='')=>`<button class="${cls}" data-do="${action}" data-id="${esc(id)}" aria-label="${label}" title="${label}">${symbol?icon(symbol):label}</button>`;
const active=(k,id)=>db.mine.some(s=>s.target===id&&s.kind===k);
const count=(k,id)=>db.stats.find(s=>s.target===id&&s.kind===k)?.n||0;
const avatar=u=>u?.avatar?`<img class="avatar" alt="" src="/img/${u.avatar}">`:`<span class="avatar">${esc(u?.name[0]?.toUpperCase()||'Я')}</span>`;
const person=(u,sub='')=>`<a class="person" href="#user/${u.id}">${avatar(u)}<span><b>${esc(u.name)}</b>${sub?`<small>${esc(sub)}</small>`:''}</span></a>`;
const follow=u=>u.id===db.me?'':act('follow',u.id,active('follow',u.id)?'Отписаться':'Подписаться','','follow');
const listPeople=users=>users.map(u=>`<div class="row">${person(u)}${follow(u)}</div>`).join('');
const comments=id=>db.comments.filter(c=>c.post===id);
const time=p=>p.created?new Date(p.created).toLocaleDateString('ru-RU',{day:'numeric',month:'short'}):'';
const page=()=>location.hash.slice(1).split('/')[0]||'feed';
function toast(s){$('#toast').textContent=s;clearTimeout(timer);timer=setTimeout(()=>$('#toast').textContent='',3600)}
async function call(path,body){
 const form=body instanceof FormData;
 const r=await fetch('/api/'+path,body?{method:'POST',headers:{'X-Kadr':'1',...(!form?{'Content-Type':'application/json'}:{})},body:form?body:JSON.stringify(body)}:{cache:'no-store'});
 const data=await r.json();if(!r.ok)throw Error(data.error||'Ошибка сервера');return data;
}
async function load(){
 db=await call('feed');people=Object.fromEntries(db.profiles.map(u=>[u.id,u]));me=people[db.me];
 render();
}
function rail(){
 const nav=[['feed','home','Лента'],['explore','compass','Обзор'],['search','search','Поиск'],['saved','save','Сохранённое'],['profile','user','Мой профиль']];
 $('#rail').innerHTML=`<a class="logo" href="#feed"><img src="/icon.svg" width="39" alt="">Кадр</a><nav>${nav.map(([key,i,t])=>`<a aria-label="${t}" class="${key===page()?'selected':''}" href="#${key}">${icon(i)}<span>${t}</span></a>`).join('')}<button class="primary" data-do="create" aria-label="Создать пост">${icon('plus')}<span>Создать пост</span></button></nav>
 <div class="account">${me?person(me):''}${db.me?act('logout','','Выйти','logout'):`<button data-do="login">${icon('login')} Войти</button>`}</div>`;
 const popular=new Map();
 db.posts.forEach(p=>tags(p.caption).forEach(t=>popular.set(t,(popular.get(t)||0)+1)));
 const rec=db.profiles.filter(u=>u.id!==db.me&&!active('follow',u.id)&&u.id!==db.posts[0]?.author).slice(0,4);
 $('#extra').innerHTML=`<a href="#search" class="finder">${icon('search')} Поиск</a>
 ${rec.length?`<section><div class="row"><h2>Кого читать</h2><a href="#people" class="green">Все</a></div>${listPeople(rec)}</section>`:''}
 <section><h2>Популярные теги</h2><div class="tags">${[...popular].sort((a,b)=>b[1]-a[1]).slice(0,7).map(([t])=>tagLink(t)).join('')}</div></section>
 <footer><button data-do="about">О проекте</button> · Кадр © 2026</footer>`;
}
function card(p,full=false){
 const u=people[p.author],id=p.id,likes=count('like',id),saved=active('save',id),liked=active('like',id),chat=comments(id);
 return `<article><header>${person(u,p.place)}<small>${time(p)}</small>${act('menu',id,'Действия','more')}</header>
 <button class="photo" data-do="${full?'zoom':'detail'}" data-id="${id}" aria-label="Открыть фотографию"><img ${full?'':'loading="lazy"'} src="/img/${id}" alt="${esc(p.caption.split('\n')[0]||p.place||'Фотография')}"></button>
 <div class="actions"><button aria-label="Нравится" aria-pressed="${liked}" class="${liked?'liked':''}" data-do="like" data-id="${id}">${icon('heart')}${likes||''}</button>
 <button aria-label="Комментарии" data-do="chat" data-id="${id}">${icon('comment')}${chat.length||''}</button>
 ${act('share',id,'Скопировать ссылку','share')}${act('save',id,saved?'Убрать из сохранённого':'Сохранить','save',saved?'saved':'')}</div>
 ${p.caption?`<div class="caption"><a href="#user/${u.id}"><b>${esc(u.name)}</b></a>  ${caption(p.caption)}</div>`:''}
 ${full?`<div class="chat"><h3>Комментарии (${chat.length})</h3>${chat.map(c=>`<div class="comment">${avatar(people[c.author])}<div><a href="#user/${c.author}"><b>${esc(people[c.author].name)}</b></a> ${esc(c.body)}</div>${c.author===db.me?act('remove-comment',c.id,'Удалить комментарий','close'):''}</div>`).join('')}
 <form id="comment" data-id="${id}" class="row"><input name="body" placeholder="Написать комментарий…" maxlength="500" required><button aria-label="Отправить" class="green">${icon('share')}</button></form></div>`:
 chat.length?`<button class="muted" data-do="detail" data-id="${id}">Все комментарии (${chat.length})</button>`:''}</article>`;
}
const empty=s=>`<div class="empty">${icon('photo')}<p>${s}</p></div>`;
const grid=posts=>posts.length?`<div class="grid">${posts.map(p=>`<button data-do="detail" data-id="${p.id}"><img loading="lazy" src="/img/${p.id}" alt="${esc(p.caption||'Снимок')}"></button>`).join('')}</div>`:empty('Здесь пока нет снимков.');
function search(){
 const term=$('#query').value.trim().toLowerCase();
 $('#results').innerHTML=listPeople(db.profiles.filter(u=>u.name.toLowerCase().includes(term)).slice(0,6))+grid(db.posts.filter(p=>(p.place+' '+p.caption+' '+people[p.author].name).toLowerCase().includes(term)));
}
function render(){
 rail();const main=$('#main'),key=page(),id=location.hash.split('/')[1],posts=db.posts;
 let s='',title='Лента';
 const gate=`<div class="empty"><p>Войдите, чтобы открыть этот раздел.</p><button class="primary" data-do="login">Войти</button></div>`;
 if(key==='search'){title='Поиск';s='<input type="search" id="query" placeholder="Авторы, места и хештеги"><div id="results"></div>'}
 else if(key==='explore'){title='Обзор';s=grid(posts)}
 else if(key==='tag'){try{title='#'+decodeURIComponent(id)}catch{title='#'}s=grid(posts.filter(p=>tags(p.caption).includes(title.toLowerCase())))}
 else if(key==='people'){title='Фотографы';s=listPeople(db.profiles)}
 else if(key==='saved'){title='Сохранённое';s=me?grid(posts.filter(p=>active('save',p.id))):gate}
 else if(key==='post'){title='Публикация';const post=posts.find(p=>p.id===id);s=post?card(post,true):empty('Публикация недоступна.')}
 else if(key==='profile'||key==='user'){
  const u=key==='profile'?me:people[id];title=key==='profile'?'Мой профиль':'Профиль';
  if(!u)s=key==='profile'?gate:empty('Профиль не найден.');
  else{
   const own=posts.filter(p=>p.author===u.id);
   s=`<div class="profile">${avatar(u)}<div><h2>${esc(u.name)}</h2><p>${esc(u.bio)}</p><p>Публикации · ${own.length}　Подписчики · ${count('follow',u.id)}</p>${u.id===db.me?act('edit','','Редактировать профиль','','green')+'　'+act('logout','','Выйти','','muted'):follow(u)}</div></div>${grid(own)}`;
  }
 }else{
  const feed=mode==='all'?posts:posts.filter(p=>active('follow',p.author));
  s=feed.map(p=>card(p)).join('')||(me?empty('Подпишитесь на фотографов, чтобы увидеть их снимки здесь.')+listPeople(db.profiles.filter(u=>u.id!==db.me).slice(0,4)):gate);
 }
 const tabs=key==='feed'?`<div class="tabs"><button class="${mode==='all'?'on':''}" data-do="all">Все</button><button class="${mode==='subs'?'on':''}" data-do="subs">Подписки</button></div>`:'';
 const prev=$('#query')?.value||'';
 main.innerHTML=`<div class="heading"><h1>${esc(title)}</h1>${tabs}</div>`+s;
 document.title=title+' — Кадр';
 if(key==='search'){$('#query').value=prev;$('#query').oninput=search;search();$('#query').focus()}
 if(db.me&&!me&&!modal.open)edit();
}
function show(title,contents,cls=''){
 modal.className=cls;modal.innerHTML=`<div class="row modalhead"><h2>${title}</h2>${act('close','','Закрыть','close')}</div>`+contents;
 if(!modal.open)modal.showModal();modal.scrollTop=0;
}
function login(register=false){
 if(db.me&&!me)return edit();
 if(!db.accounts)return show('Вход в Кадр','<p>Для публикаций, подписок и комментариев понадобится аккаунт.</p><a class="primary" target="_top" href="/signin-with-chatgpt?return_to=%2F">Войти через ChatGPT</a>');
 show(register?'Регистрация':'Вход в Кадр',`<form id="${register?'register':'login'}"><label>Логин<input name="login" required pattern="[a-zA-Z0-9_]{3,30}" placeholder="Латиница, цифры или _" autocomplete="username"></label><label>Пароль<input name="password" type="password" required minlength="8" maxlength="128" placeholder="Не менее 8 символов" autocomplete="${register?'new-password':'current-password'}"></label><button class="primary">${register?'Создать аккаунт':'Войти'}</button></form><br>${act(register?'login':'register','',register?'Уже есть аккаунт':'Зарегистрироваться','','green')}`);
}
function edit(){
 show(me?'Редактировать профиль':'Создайте профиль',`<form id="profile"><label>Ваше имя<input name="name" maxlength="36" value="${esc(me?.name)}" required></label><label>О себе<textarea name="bio" maxlength="160">${esc(me?.bio)}</textarea></label><label>Фото профиля<input type="file" name="image" accept="image/*"></label><button class="primary">Сохранить</button></form>`);
}
function create(){
 show('Новая публикация',`<form id="post"><label class="picker">${icon('photo')}Выбрать фотографию<input type="file" required name="image" accept="image/*"><img id="preview" alt=""></label><textarea name="caption" placeholder="Описание и #теги" maxlength="1000"></textarea><input name="place" placeholder="Место съёмки" maxlength="70"><small>Публикацию увидят все посетители.</small><button class="primary">Опубликовать</button></form>`);
 $('.picker input').onchange=e=>{const f=e.target.files[0];if(f)$('#preview').src=URL.createObjectURL(f)};
}
async function convert(file,side){
 if(file.size>25000000)throw Error('Выберите фото до 25 МБ.');
 const bitmap=await createImageBitmap(file).catch(()=>{throw Error('Не удалось открыть фото. Попробуйте JPG или PNG.')});
 const scale=Math.min(1,side/Math.max(bitmap.width,bitmap.height));
 const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
 const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
 const jpg=await new Promise(r=>canvas.toBlob(r,'image/jpeg',.87));if(!jpg)throw Error('Не удалось обработать фото');return jpg;
}
const go=hash=>{if(location.hash==='#'+hash){render();window.scrollTo(0,0)}else location.hash=hash};
function fail(e){
 if(modal.open){let el=$('#err');if(!el){el=document.createElement('p');el.id='err';modal.append(el)}el.textContent=e.message;el.scrollIntoView({block:'nearest'})}
 else toast(e.message);
}
document.addEventListener('click',async event=>{
 if(event.target===modal){const r=modal.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)modal.close();return}
 const btn=event.target.closest('[data-do]');if(!btn||busy)return;
 const {do:a,id}=btn.dataset;
 try{
  if(a==='close')return modal.close();
  if(a==='about')return show('О проекте','<p>Кадр — учебная фотосеть. Здесь можно делиться фотографиями, подписываться на авторов и сохранять понравившиеся снимки.</p><p>Первые шесть профилей, их фотографии и комментарии созданы для демонстрации. Публикации пользователей видны всем. Размещайте только те снимки, которыми вправе делиться.</p>');
  if(a==='login'||a==='register')return login(a==='register');
  if(a==='all'||a==='subs'){mode=a;return render()}
  if(a==='detail'||a==='chat'){go('post/'+id);if(a==='chat')setTimeout(()=>$('#comment input')?.focus(),70);return}
  if(a==='zoom')return show('Фотография',`<img src="/img/${id}" class="large" alt="Фотография">`,'wide');
  if(a==='menu')return show('Публикация',`<div class="stack">${act('share',id,'Скопировать ссылку')}${db.posts.find(p=>p.id===id).author===db.me?act('ask',id,'Удалить публикацию','','danger'):act('save',id,active('save',id)?'Убрать из сохранённого':'Сохранить')}</div>`);
  if(a==='share'){
   const url=location.origin+'/#post/'+id;
   try{await navigator.clipboard.writeText(url);modal.close();toast('Ссылка скопирована')}catch{show('Ссылка на публикацию',`<input readonly value="${esc(url)}">`)}return
  }
  if(a==='logout'){
   if(!db.accounts){window.top.location.href='/signout-with-chatgpt?return_to=%2F';return}
   await call('logout',{});mode='all';await load();go('feed');return;
  }
  if(!me)return login();
  if(a==='edit')return edit();
  if(a==='create')return create();
  if(a==='ask')return show('Удалить публикацию?',`<p>Фото и комментарии будут удалены.</p>${act('delete',id,'Удалить','','danger')}`);
  busy=true;
  if(['like','follow','save'].includes(a)){
   const on=!active(a,id);await call('react',{id,kind:a,active:on});if(a==='save')toast(on?'Снимок сохранён':'Снимок убран из сохранённого');
  }else if(['delete','remove-comment'].includes(a))await call(a,{id});
  modal.close();await load();if(a==='delete')go('feed');
 }catch(e){fail(e)}finally{busy=false}
});
document.addEventListener('submit',async e=>{
 e.preventDefault();if(busy)return;
 const form=e.target,action=form.id,fd=new FormData(form),obj=Object.fromEntries(fd);
 if(action==='comment'&&!me)return login();
 const btn=form.querySelector('button');btn.disabled=true;busy=true;
 try{
  if(action==='post'||action==='profile'){
   if(obj.image.size)fd.set('image',await convert(obj.image,action==='post'?1800:350),'photo.jpg');
   if(action==='profile'){
    await call('profile',{name:obj.name,bio:obj.bio});
    if(obj.image.size)await call('avatar',fd);
   }else{await call('post',fd);mode='all'}
  }else await call(action,{...obj,id:form.dataset.id});
  modal.close();await load();
  if(action==='post'){go('feed');toast('Фотография опубликована')}
  if(action==='comment')$('#comment input')?.focus();
 }catch(e){fail(e)}finally{busy=false;btn.disabled=false}
});
window.onhashchange=()=>{modal.close();if(db)render();window.scrollTo(0,0)};
load().catch(()=>$('#main').innerHTML='<p>Не удалось загрузить ленту. <a href="/">Повторить</a></p>');
