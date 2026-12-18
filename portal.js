const API_BASE=/github\.io$/.test(location.hostname)?'https://shotphx.pages.dev':'';
const TOKEN_KEY='shot-session-token';
const savedToken=()=>{try{return localStorage.getItem(TOKEN_KEY)||''}catch{return ''}};
const saveToken=t=>{try{t?localStorage.setItem(TOKEN_KEY,t):localStorage.removeItem(TOKEN_KEY)}catch{}};
import {viewer} from './photo-viewer.js?v=20261216e';
const $=s=>document.querySelector(s);
const adminPath=/\/admin(?:\.html)?\/?$/.test(location.pathname);
if(!adminPath){document.body.classList.add('client-view');document.querySelector('.header .brand').removeAttribute('href');}
if(adminPath){$('#login-title').textContent='دخول الإدارة';$('#login-intro').textContent='الصفحة دي لإدارة الطلبات والرفع، مش لدخول العملاء.';}
const els={login:$('#login-panel'),client:$('#client-panel'),owner:$('#owner-panel'),check:$('#checking'),out:$('#logout')};
const errors={login:'اسم المستخدم أو كلمة السر مش صح.',slow:'محاولات كتير. استنى شوية وجرب تاني.',invalid:'راجع البيانات المدخلة.',conflict:'الاسم مستخدم قبل كده أو الطلب اتغيّر. راجع لوحة الإدارة.',unavailable:'الخدمة مش متاحة دلوقتي. جرّب تاني.',not_found:'الطلب مش متاح لحسابك.',capacity:'المساحة قربت تخلص والرفع اتوقف. مفيش حاجة اتحذفت.',storage_off:'التخزين الحقيقي لسه مش متوصل.',upload_failed:'الملف ما تأكدش وصوله. المساحة لسه محجوزة لحد المراجعة.',incomplete:'الطلب لسه ناقص صور أو ملف ZIP.',unauthorized:'جلستك خلصت. سجّل دخول تاني.'};
const say=(el,text='',bad=false)=>{el.textContent=text;el.classList.toggle('bad',bad);};
const fail=(el,e)=>say(el,(errors[e.message]||e.message||errors.unavailable)+(e.diagnostic?` (${e.diagnostic})`:''),true);
function show(panel){for(const name of ['login','client','owner','check']){const el=els[name];if(el)el.hidden=name!==panel;}els.out.hidden=!['client','owner'].includes(panel);}
const mk=(tag,text,klass)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(klass)node.className=klass;return node;};
async function api(path,{method='GET',data,body}={}){
  const headers={...(method==='PUT'?{'Content-Type':'application/octet-stream'}:method==='POST'?{'Content-Type':'application/json'}:{}),...(savedToken()?{Authorization:'Bearer '+savedToken()}:{})};
  const r=await fetch(`${API_BASE}/api/${path}`,{method,headers,credentials:API_BASE?'omit':'same-origin',body:body??(method==='POST'?JSON.stringify(data||{}):undefined),cache:'no-store'});
  let value;try{value=await r.json();}catch{throw Error('unavailable');}
  if(!r.ok){const e=Error(value.error||'unavailable');e.diagnostic=value.diagnostic;throw e;}return value;
}
const localeDate=s=>new Intl.DateTimeFormat('ar-EG',{dateStyle:'medium',timeZone:'UTC'}).format(new Date(`${s}T00:00:00Z`));
const cairo=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo'}).format(new Date());
let photos=[],uploaded=null,storage=null,loadingOrder=0,activeOrder=null;
let ownerClients=[],ownerOrders=[],filterClient=null,activeTab='clients',inspected=null;
async function openOrder(orderId){
  const stamp=++loadingOrder;
  $('#active-order').hidden=true;say($('#client-msg'),'بنفتح الصور…');
  try{
    const value=await api(`orders/${orderId}`);if(stamp!==loadingOrder)return;
    const {order,download}=value;photos=value.photos;activeOrder=order.id;$('#order-message-form').reset();say($('#order-message-status'),'');
    document.querySelectorAll('.order-button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.id===order.id)));
    $('#order-name').textContent=order.title;
    $('#order-meta').textContent=`${localeDate(order.date)} · ${order.fileCount} ملفات · ${sizeText(order.bytes)}`;
    const dl=$('#download-all');dl.hidden=!download;if(download)dl.href=download;
    const note=$('#zip-note');note.hidden=Boolean(download)||photos.length===0;note.textContent='الطلب ده أكبر من حد التنزيل كملف واحد. افتح أي صورة ونزّلها لوحدها.';
    const items=photos.map((p,i)=>{
      const btn=mk('button',undefined,'photo-button');btn.type='button';btn.setAttribute('aria-label',`افتح ${p.label}`);
      const img=mk('img');img.alt=p.label;img.loading='lazy';img.decoding='async';img.src=p.preview;btn.append(img);
      btn.addEventListener('click',()=>viewer().open(photos.map(p=>({...p,download:`${p.full}?download=1`})),i,btn));return btn;
    });
    $('#photos').replaceChildren(...items);$('#active-order').hidden=false;say($('#client-msg'),photos.length?'':'الطلب مش فيه صور لسه.');
  }catch(e){if(stamp===loadingOrder)fail($('#client-msg'),e);}
}
async function showClient(account){
  show('client');$('#welcome').textContent=`أهلا ${account.name}. هنا هتلاقي الطلبات اللي اتسلّمت لك.`;
  try{
    const {orders}=await api('orders');
    const buttons=orders.map(o=>{
      const b=mk('button',o.title,'order-button');b.type='button';b.dataset.id=o.id;b.setAttribute('aria-pressed','false');
      b.append(mk('small',localeDate(o.date)));b.addEventListener('click',()=>openOrder(o.id));return b;
    });
    $('#orders').replaceChildren(...buttons);$('#orders').hidden=orders.length<2;
    if(orders.length)await openOrder(orders[0].id);else say($('#client-msg'),'مفيش طلب نزل لحسابك لسه.');
  }catch(e){fail($('#client-msg'),e);}
}
function setCapacity(info){
  storage=info;
  const d=info.demo?'ميجابايت':'جيجابايت';const divisor=info.demo?1000000:1000000000;
  const format=n=>info.demo?`${(n/divisor).toLocaleString('ar-EG',{maximumFractionDigits:2})} ${d}`:sizeText(n), free=n=>info.demo?format(n):`${(n/1e9).toLocaleString('ar-EG',{maximumFractionDigits:4})} جيجابايت`;
  const p=$('#capacity');p.classList.toggle('warning',info.used>=info.warn||!info.enabled);
  p.textContent=info.enabled?`مساحة الصور: ${format(info.used)} من ${format(info.cap)}. المتبقي ${free(Math.max(0,info.cap-info.used))}.${info.used>=info.warn?' المساحة قربت تخلص. الرفع هيقف عند الحد ومفيش حاجة هتتمسح تلقائي.':''}`:'التخزين الحقيقي مش متوصل. الرفع مش هيشتغل قبل تفعيله.';
}
function selectOptions(select,rows,label){const placeholder=mk('option',label);placeholder.value='';const previous=select.value;select.replaceChildren(placeholder,...rows.map(r=>{const o=mk('option',r.label);o.value=r.id;return o;}));if(rows.some(r=>r.id===previous))select.value=previous;}
const recordStatuses={ready:'متاح للعميل',draft:'مسودة',archived:'محذوف من البوابة'};
const uploadStatuses={reserved:'الرفع جاري',verified:'تم التحقق',uncertain:'يحتاج مراجعة',purged:'اتحذف من التخزين'};
const sizeText=n=>n>=1e9?`${(n/1e9).toLocaleString('ar-EG',{maximumFractionDigits:2})} جيجابايت`:n>=1e6?`${(n/1e6).toLocaleString('ar-EG',{maximumFractionDigits:2})} ميجابايت`:n>=1e3?`${(n/1e3).toLocaleString('ar-EG',{maximumFractionDigits:1})} كيلوبايت`:`${Number(n||0).toLocaleString('ar-EG')} بايت`;
const stampDate=n=>n?new Intl.DateTimeFormat('ar-EG',{dateStyle:'medium',timeStyle:'short',timeZone:'Africa/Cairo'}).format(new Date(n*1000)):'غير مسجل';
const action=(text,fn,cls='outline')=>{const b=mk('button',text,`pill ${cls}`);b.type='button';b.addEventListener('click',fn);return b;};
function setTab(tab){
  if(!['clients','orders','uploads','inbox','settings'].includes(tab))return;
  activeTab=tab;
  document.querySelectorAll('[data-tab]').forEach(t=>{t.setAttribute('aria-selected',`${t.dataset.tab===tab}`);t.tabIndex=t.dataset.tab===tab?0:-1;});
  document.querySelectorAll('[data-pane]').forEach(p=>p.hidden=p.dataset.pane!==tab);
  if(adminPath&&location.hash!==`#${tab}`)history.replaceState(null,'',`#${tab}`);
}
document.querySelectorAll('[data-tab]').forEach(t=>t.addEventListener('click',()=>setTab(t.dataset.tab)));
$('.admin-tabs')?.addEventListener('keydown',e=>{
  const list=[...document.querySelectorAll('[data-tab]')],i=list.findIndex(x=>x===document.activeElement);if(i<0)return;
  const j=e.key==='ArrowLeft'?(i+1)%list.length:e.key==='ArrowRight'?(i+list.length-1)%list.length:e.key==='Home'?0:e.key==='End'?list.length-1:-1;
  if(j>=0){e.preventDefault();setTab(list[j].dataset.tab);list[j].focus();}
});
let pendingConfirm;
function confirmAction({title,description,word,run}){
  pendingConfirm={word,run};$('#confirm-heading').textContent=title;$('#confirm-description').textContent=description;
  const input=$('#confirm-form').elements.confirmation;
  input.value='';input.required=Boolean(word);input.placeholder=word||'';$('#confirm-label').hidden=!word;say($('#confirm-status'),'');$('#confirm-action').showModal();
}
$('#confirm-cancel')?.addEventListener('click',()=>$('#confirm-action').close());
$('#confirm-form')?.addEventListener('submit',async e=>{
  e.preventDefault();if(!pendingConfirm)return;
  const form=e.currentTarget,b=form.querySelector('[type=submit]'),p=pendingConfirm;const supplied=form.elements.confirmation.value.trim();
  if(p.word&&supplied!==p.word){say($('#confirm-status'),`اكتب «${p.word}» بالظبط.`,true);return;}
  b.disabled=true;try{await p.run(supplied);$('#confirm-action').close();}catch(ex){fail($('#confirm-status'),ex);}finally{b.disabled=false;}
});
function renderClients(){
  const q=$('#client-search').value.trim().toLowerCase();
  const cards=ownerClients.filter(c=>!q||`${c.name} ${c.username}`.toLowerCase().includes(q)).map(c=>{
    const box=mk('article',undefined,'record');box.append(mk('strong',c.name));
    box.append(mk('p',`${c.username} · ${c.active?'الدخول متاح':'الدخول موقوف'} · ${c.orders} طلب`, 'record-data'));
    box.append(mk('p',`اتعمل: ${stampDate(c.created_at)} · آخر تنزيل: ${stampDate(c.last_download_at)}`,'record-data'));
    const buttons=mk('div',undefined,'record-actions');
    buttons.append(action('طلباته',()=>{filterClient=c.id;renderOrders();setTab('orders');}));
    buttons.append(action('كلمة سر جديدة',()=>confirmAction({title:`إعادة ضبط كلمة سر ${c.name}`,description:'الكلمة القديمة والجلسات الحالية هتبطل فوراً. هتظهر كلمة جديدة مرة واحدة.',run:async()=>{const v=await api(`owner/clients/${c.id}/reset`,{method:'POST'});showCredential(v.username,v.password);say($('#owner-client-msg'),'كلمة السر اتغيرت.');}})));
    buttons.append(action(c.active?'وقف الدخول':'رجّع الدخول',()=>confirmAction({title:c.active?'وقف دخول العميل':'رجّع دخول العميل',description:c.active?'الدخول وروابط الطلبات هتتوقف فوراً. الصور مش هتتمسح.':'العميل هيقدر يسجّل دخول تاني بكلمة سره الحالية.',run:async()=>{await api(`owner/clients/${c.id}/${c.active?'revoke':'restore'}`,{method:'POST'});await reloadOwner();}}),c.active?'danger':'outline'));
    box.append(buttons);return box;
  });$('#client-records').replaceChildren(...(cards.length?cards:[mk('p','مفيش عملاء مطابقين.') ]));
}
$('#client-search')?.addEventListener('input',renderClients);
$('#clear-order-filter')?.addEventListener('click',()=>{filterClient=null;renderOrders();});
function renderOrders(){
  const c=ownerClients.find(x=>x.id===filterClient), orders=c?ownerOrders.filter(o=>o.client_id===c.id):ownerOrders;
  $('#order-filter').hidden=!c;$('#clear-order-filter').hidden=!c;$('#order-filter').textContent=c?`طلبات ${c.name}`:'';
  $('#owner-orders').replaceChildren(...(orders.length?orders.map(o=>{
    const li=mk('li');li.append(action(o.title,()=>inspectOrder(o.id)));li.append(mk('span',`${o.client} · ${recordStatuses[o.state]||o.state} · ${o.photo_count} صور · ${sizeText(o.bytes)}`,'history-meta'));return li;
  }):[mk('li','لسه مفيش طلبات.')]));
}
async function inspectOrder(id){
  const box=$('#order-inspector');box.hidden=false;say($('#inspect-messages'),'بنفتح تفاصيل الطلب…');
  try{
    const {order,photos:files,zip}=await api(`owner/orders/${id}`);inspected=id;
    $('#inspect-title').textContent=order.title;const zipLabel=zip==='stream'?'ZIP بيتجهز وقت التنزيل':zip==='individual'?'تنزيل صورة بصورة':'ألبوم قديم';
    $('#inspect-summary').textContent=`${recordStatuses[order.state]||order.state} · ${files.length} صور · ${sizeText(order.bytes)} محجوزة · ${zipLabel} · اتعمل: ${stampDate(order.created_at)} · آخر تنزيل: ${stampDate(order.last_download_at)}`;
    const ownerPhotos=files.map(f=>({label:f.label,full:`/api/owner/orders/${id}/photos/${f.id}`}));
    $('#inspect-files').replaceChildren(...files.map((f,index)=>{
      const figure=mk('figure'),image=mk('img'),link=mk('button',undefined,'photo-button');link.type='button';link.setAttribute('aria-label',`افتح ${f.label}`);
      image.src=ownerPhotos[index].full;image.alt=f.label;image.loading='lazy';image.decoding='async';link.append(image);link.addEventListener('click',()=>viewer().open(ownerPhotos,index,link));
      figure.append(link,mk('figcaption',`${f.label}${f.bytes?' · '+sizeText(f.bytes):''}`));return figure;
    }));
    const buttons=[];
    if(order.state==='draft'){buttons.push(action('ارفع صور للطلب',()=>{setTab('uploads');$('#draft-select').value=id;}));if(files.length)buttons.push(action('افتح الطلب للعميل',()=>confirmAction({title:'فتح الطلب للعميل',description:'الصور هتبقى متاحة لحساب العميل ده فقط.',run:async()=>{await api(`owner/orders/${id}/publish`,{method:'POST'});await reloadOwner();await inspectOrder(id);}}),'primary'));}
    if(order.state!=='archived')buttons.push(action('احذف الطلب من البوابة',()=>confirmAction({title:'حذف الطلب من البوابة',description:'العميل مش هيقدر يفتح الطلب أو ينزّل منه. الملفات نفسها هتفضل موجودة لحد ما تحذفها نهائي من لوحة الإدارة.',word:'حذف',run:async confirmation=>{await api(`owner/orders/${id}/remove`,{method:'POST',data:{confirmation,title:order.title}});await reloadOwner();await inspectOrder(id);}}),'danger'));
    if(order.state==='archived'&&order.bytes>0)buttons.push(action('احذف الملفات نهائي',()=>confirmAction({title:'حذف نهائي من التخزين الأساسي',description:'مينفعش ترجع الصور بعد حذفها. هنحذف بس النسخ اللي نعرف معرّفها بالتحديد ونحدّث المساحة. ده مش بيمسح نسخ خارجية.',word:'حذف نهائي',run:async confirmation=>{const r=await api(`owner/orders/${id}/purge`,{method:'POST',data:{confirmation,title:order.title}});await reloadOwner();await inspectOrder(id);say($('#inspect-messages'),r.needsReview?'في ملفات محتاجة مراجعة قبل ما تتمسح. المساحة اللي اتأكد حذفها بس هي اللي اتفضت.':r.remaining?`اتفضى ${sizeText(r.reclaimed)}. فاضل ${r.remaining} ملف؛ تقدر تكمّل الحذف بنفس الزر.`:`اتفضى ${sizeText(r.reclaimed)} من التخزين.`);}}),'danger'));
    $('#inspect-actions').replaceChildren(...buttons);say($('#inspect-messages'),'');
  }catch(e){fail($('#inspect-messages'),e);}
}
async function reloadOwner(){
  const [clientInfo,orderInfo,bookingInfo,backup,historyInfo,incoming]=await Promise.all([api('owner/clients'),api('owner/orders'),api('owner/bookings'),api('owner/backups'),api('owner/uploads'),api('owner/messages')]);
  ownerClients=clientInfo.clients;ownerOrders=orderInfo.orders;setCapacity(orderInfo.storage);
  selectOptions($('#customer-select'),ownerClients.filter(c=>c.active).map(c=>({id:c.id,label:`${c.name} (${c.username})`})), 'اختار العميل');
  selectOptions($('#draft-select'),ownerOrders.filter(o=>o.state==='draft').map(o=>({id:o.id,label:`${o.title} / ${o.client}`})),'اختار الطلب');
  renderClients();renderOrders();
  const unread=new Map([['wedding','مناسبة'],['portrait','بورتريه'],['products','منتجات'],['other','أخرى']]);
  $('#booking-list').replaceChildren(...(bookingInfo.bookings.length?bookingInfo.bookings.map(b=>mk('li',`${b.client_name} · ${unread.get(b.service)||b.service} · ${localeDate(b.when_preferred)} · ${b.phone}${b.details?' · '+b.details:''}`)):[mk('li','لسه مفيش طلبات حجز.')]));
  $('#upload-history').replaceChildren(...(historyInfo.uploads.length?historyInfo.uploads.map(h=>{
    const li=mk('li',`${h.filename||'ملف'} · ${uploadStatuses[h.state]||h.state}`);li.append(mk('span',`${h.title} · ${sizeText(h.bytes)} · ${stampDate(h.created_at)}`,'history-meta'));return li;
  }):[mk('li','لسه مفيش عمليات رفع.')]));
  $('#incoming-messages').replaceChildren(...(incoming.messages.length?incoming.messages.map(m=>{
    const li=mk('li');li.append(mk('strong',`${m.client} · ${m.title}${m.read_at?'':' · جديدة'}`),mk('p',m.body,'paragraph-preserve'),mk('span',stampDate(m.created_at),'history-meta'));
    if(!m.read_at)li.append(action('علّم كمقروءة',async()=>{try{await api(`owner/messages/${m.id}/read`,{method:'POST'});await reloadOwner();}catch(e){fail($('#owner-msg'),e);}}));return li;
  }):[mk('li','لسه مفيش رسايل.')]));
  const enabled=backup.targets.filter(t=>t.active);
  $('#backup-status').textContent=enabled.length?`${enabled.length} وجهة مضافة. نجاح النسخ بيظهر بعد التحقق منه.`:'النسخة التانية مش مفعّلة، ومفيش ملفات بتتنسخ دلوقتي.';
}
async function showOwner(){show('owner');const tab=location.hash.slice(1);setTab(['clients','orders','uploads','inbox','settings'].includes(tab)?tab:'clients');$('#order-form').elements.date.value=cairo();try{await reloadOwner();}catch(e){fail($('#owner-msg'),e);}}
async function openAccount(account){if(account.role==='owner'){if(!adminPath){location.replace('/admin');return;}return showOwner();}if(adminPath){await api('logout',{method:'POST'}).catch(()=>{});saveToken('');show('login');say($('#login-msg'),'الحساب ده للعملاء بس. افتح بوابة العملاء من الرئيسية.',true);return;}return showClient(account);}
function onForm(sel,msg,handler){
  const form=$(sel),output=$(msg);form.addEventListener('submit',async e=>{
    e.preventDefault();const btn=form.querySelector('button[type=submit]');btn.disabled=true;say(output,'');
    try{await handler(form,Object.fromEntries(new FormData(form)),output);}catch(e){fail(output,e);}finally{btn.disabled=false;}
  });
}
onForm('#login-form','#login-msg',async(form,data)=>{const v=await api('login',{method:'POST',data});if(v.token)saveToken(v.token);form.reset();await openAccount(v.account);});
function clearSecret(){$('#credential').textContent='';$('#credential-username').textContent='';$('#credential-card').hidden=true;}
function showCredential(name,password){$('#credential').textContent=password;$('#credential-username').textContent=name;$('#credential-card').hidden=false;setTab('clients');}
$('#hide-secret')?.addEventListener('click',clearSecret);
els.out.addEventListener('click',async()=>{
  try{await api('logout',{method:'POST'}).catch(()=>{});saveToken('');}catch(e){if(e.message!=='unauthorized'){fail(els.owner.hidden?$('#client-msg'):$('#owner-msg'),e);return;}}
  clearSecret();location.replace(adminPath?'/admin':'/portal');
});
if($('#client-form'))onForm('#client-form','#owner-client-msg',async(form,data,msg)=>{
  clearSecret();const created=await api('owner/clients',{method:'POST',data});form.reset();showCredential(created.username,created.password);say(msg,`اتعمل حساب ${created.username}.`);await reloadOwner();$('#customer-select').value=created.id;
});
if($('#order-form'))onForm('#order-form','#owner-order-msg',async(form,data,msg)=>{
  const created=await api('owner/orders',{method:'POST',data});form.reset();form.elements.date.value=cairo();await reloadOwner();$('#draft-select').value=created.id;say(msg,'الطلب اتعمل كمسودة. افتح تبويب سجل الرفع عشان ترفع الصور.');
});
const hashFile=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await b.arrayBuffer())),x=>x.toString(16).padStart(2,'0')).join('');
async function uploadBlob(order,blob,pos,crc32){
  const args=new URLSearchParams({kind:'photo',pos:String(pos),bytes:String(blob.size),mime:blob.type,name:blob.name||'',checksum:await hashFile(blob),crc:String(await crc32(blob))});
  return api(`owner/orders/${order}/upload?${args}`,{method:'PUT',body:blob});
}
if($('#upload-form'))onForm('#upload-form','#upload-msg',async(form,data,msg)=>{
  uploaded=null;$('#ready-control').hidden=true;
  const {orderId}=data,files=[...$('#upload-photos').files];
  if(!storage?.enabled)throw Error('storage_off');
  if(!orderId||!files.length||files.length>500)throw Error('اختار من صورة واحدة لـ ٥٠٠ صورة.');
  const limit=storage.chunkBytes;
  const originals=files.reduce((n,f)=>n+f.size,0);
  if(files.some(f=>f.size>limit||!['image/jpeg','image/png','image/webp','image/avif'].includes(f.type)))throw Error('في صورة أكبر من حد الملف أو نوعها مش مدعوم.');
  if(storage.used+originals>storage.cap)throw Error('capacity');
  const {crc32}=await import('./zip.js');
  for(let i=0;i<files.length;i++){say(msg,`بنرفع الصور: ${i+1} / ${files.length}`);await uploadBlob(orderId,files[i],i,crc32);}
  await reloadOwner();uploaded=orderId;$('#ready-control').hidden=false;say(msg,'الصور وصلت. الطلب لسه مش ظاهر للعميل لحد ما تفتحه.');
});
$('#publish-order')?.addEventListener('click',async()=>{
  if(!uploaded)return;const b=$('#publish-order');b.disabled=true;
  try{await api(`owner/orders/${uploaded}/publish`,{method:'POST'});$('#ready-control').hidden=true;uploaded=null;$('#upload-form').reset();await reloadOwner();say($('#upload-msg'),'الطلب بقى متاح لحساب العميل المحدد بس.');}
  catch(e){fail($('#upload-msg'),e);}finally{b.disabled=false;}
});
if($('#order-message-form'))onForm('#order-message-form','#order-message-status',async(form,data,msg)=>{if(!activeOrder)return;await api(`orders/${activeOrder}/message`,{method:'POST',data});form.reset();say(msg,'الرسالة اتسجلت لأحمد.');});
if($('#password-form'))onForm('#password-form','#owner-password-msg',async(form,data,msg)=>{await api('owner/password',{method:'POST',data});form.reset();say(msg,'اتحفظت كلمة السر الجديدة.');});
(async()=>{try{const v=await api('session');await openAccount(v.account);}catch(e){show('login');if(e.message!=='unauthorized')fail($('#login-msg'),e);}})();
