'use strict';
const form=document.querySelector('#booking-form'),msg=document.querySelector('#book-message');
const date=form.elements.date;
const cairoDay=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo'}).format(new Date());
date.min=cairoDay();
form.addEventListener('submit',async e=>{
  e.preventDefault();const btn=form.querySelector('button');btn.disabled=true;msg.classList.remove('bad');msg.textContent='بنسجّل طلب الحجز…';
  try{
    const payload=Object.fromEntries(new FormData(form));
    let stored=null;
    try{
      const r=await fetch('https://shotphx.pages.dev/api/booking',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const v=await r.json();
      if(r.ok)stored=v.id;
    }catch(_){stored=null;}
    if(/github\.io$/.test(location.hostname)){
      const txt=['طلب حجز من موقع Shot PhotoGraphy','الاسم: '+payload.name,'الموبايل: '+payload.phone,'نوع التصوير: '+payload.service,'اليوم: '+payload.date,payload.notes?'ملاحظات: '+payload.notes:''].filter(Boolean).join('\n');
      msg.textContent=stored?'اتسجّل طلبك في لوحة الإدارة، وفتحنا واتساب كمان علشان تبعته لأحمد. ده مش تأكيد للميعاد.':'فتحنا واتساب علشان تبعت الطلب. ده مش تأكيد للميعاد.';
      form.reset();btn.disabled=false;
      location.href='https://wa.me/201032796565?text='+encodeURIComponent(txt);
      return;
    }
    if(!stored)throw new Error('unavailable');
    msg.textContent=`اتسجّل طلب الحجز برقم ${stored}. ده مش تأكيد للميعاد.`;form.reset();
  }catch(e){msg.classList.add('bad');msg.textContent=e.message==='invalid'?'راجع رقم الموبايل والتاريخ وحاول تاني.':e.message==='slow'?'استنى شوية قبل ما تبعت طلب تاني.':'مش قادرين نسجّل الطلب دلوقتي. جرّب تاني.';}
  finally{btn.disabled=false;}
});

const frames=[
  {src:'img/work/full/f2-1056941239789315.webp',blur:'img/work/full/f2-1056941239789315.webp',alt:'لقطة من تصوير أفراح من أعمال أحمد فريد',label:'تصوير أفراح'},
  {src:'img/work/full/f2-4851340851613179.webp',blur:'img/work/full/f2-4851340851613179.webp',alt:'بورتريه من أعمال أحمد فريد',label:'بورتريه'},
  {src:'img/work/full/f2-4333603313386938.webp',blur:'img/work/full/f2-4333603313386938.webp',alt:'لقطة من تصوير أفراح من أعمال أحمد فريد',label:'تصوير أفراح'},
  {src:'img/work/full/fb-655752093223140.webp',blur:'img/work/full/fb-655752093223140.webp',alt:'لقطة من تصوير مناسبات من أعمال أحمد فريد',label:'تصوير مناسبات'},
  {src:'img/work/full/f2-3407584832655462.webp',blur:'img/work/full/f2-3407584832655462.webp',alt:'لقطة من تصوير أفراح من أعمال أحمد فريد',label:'تصوير أفراح'},
  {src:'img/work/full/f2-678242284307454.webp',blur:'img/work/full/f2-678242284307454.webp',alt:'بورتريه من أعمال أحمد فريد',label:'بورتريه'},
  {src:'img/work/prod-hi/f2-1527263976090370.webp',blur:'img/work/prod-hi/f2-1527263976090370.webp',alt:'صورة منتجات من أعمال أحمد فريد',label:'تصوير منتجات'},
  {src:'img/work/full/fb-515928777223900.webp',blur:'img/work/full/fb-515928777223900.webp',alt:'لقطة من تصوير أفراح من أعمال أحمد فريد',label:'تصوير أفراح'},
  {src:'img/work/full/f2-3653663798047563.webp',blur:'img/work/full/f2-3653663798047563.webp',alt:'بورتريه من أعمال أحمد فريد',label:'بورتريه'},
  {src:'img/work/full/f2-4416837158396886.webp',blur:'img/work/full/f2-4416837158396886.webp',alt:'لقطة من تصوير أفراح من أعمال أحمد فريد',label:'تصوير أفراح'},
  {src:'img/work/full/f2-632073965609380.webp',blur:'img/work/full/f2-632073965609380.webp',alt:'لقطة من تصوير مناسبات من أعمال أحمد فريد',label:'تصوير مناسبات'},
  {src:'img/work/full/f2-3653661971381079.webp',blur:'img/work/full/f2-3653661971381079.webp',alt:'بورتريه من أعمال أحمد فريد',label:'بورتريه'},
  {src:'img/work/full/f2-618517593631684.webp',blur:'img/work/full/f2-618517593631684.webp',alt:'لقطة من تصوير أفراح من أعمال أحمد فريد',label:'تصوير أفراح'},
  {src:'img/work/full/f2-519449820205129.webp',blur:'img/work/full/f2-519449820205129.webp',alt:'صورة طبيعة من أعمال أحمد فريد',label:'صور متنوعة'},
  {src:'img/work/full/f2-733295478820561.webp',blur:'img/work/full/f2-733295478820561.webp',alt:'لقطة من تصوير أفراح من أعمال أحمد فريد',label:'تصوير أفراح'},
  {src:'img/work/full/f2-632075625609214.webp',blur:'img/work/full/f2-632075625609214.webp',alt:'بورتريه من أعمال أحمد فريد',label:'بورتريه'},
  {src:'img/work/full/fb-1558645804216050.webp',blur:'img/work/full/fb-1558645804216050.webp',alt:'لقطة من تصوير أفراح من أعمال أحمد فريد',label:'تصوير أفراح'},
  {src:'img/work/prod-hi/f2-1527264136090354.webp',blur:'img/work/prod-hi/f2-1527264136090354.webp',alt:'صورة منتجات من أعمال أحمد فريد',label:'تصوير منتجات'},
  {src:'img/work/full/f2-774516224698486.webp',blur:'img/work/full/f2-774516224698486.webp',alt:'لقطة من تصوير أفراح من أعمال أحمد فريد',label:'تصوير أفراح'},
  {src:'img/work/full/f2-1372938914856211.webp',blur:'img/work/full/f2-1372938914856211.webp',alt:'لقطة من تصوير مناسبات من أعمال أحمد فريد',label:'تصوير مناسبات'},
  {src:'img/work/full/f2-549244993892278.webp',blur:'img/work/full/f2-549244993892278.webp',alt:'لقطة من تصوير أفراح من أعمال أحمد فريد',label:'تصوير أفراح'},
  {src:'img/work/full/f2-3750080098405932.webp',blur:'img/work/full/f2-3750080098405932.webp',alt:'بورتريه من أعمال أحمد فريد',label:'بورتريه'},
  {src:'img/work/full/f2-4314711611942775.webp',blur:'img/work/full/f2-4314711611942775.webp',alt:'لقطة من تصوير أفراح من أعمال أحمد فريد',label:'تصوير أفراح'},
  {src:'img/work/full/f2-519449836871794.webp',blur:'img/work/full/f2-519449836871794.webp',alt:'صورة طبيعة من أعمال أحمد فريد',label:'صور متنوعة'},
 ];

// Hero strip: three photos on screen, one third per step.
(() => {
 const holder=document.querySelector('.hero-photo.hero-strip'); if(!holder)return;
 const track=holder.querySelector('.hero-track'),toggle=holder.querySelector('.hero-toggle'),counter=holder.querySelector('.hero-frame');
 if(!track||!toggle||!track.children.length)return;
 const total=frames.length,PERIOD=1200;
 let start=0,timer=0,inView=true,paused=false,busy=false;
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const canPlay=()=>!paused&&!reduced.matches&&!document.hidden&&inView&&!document.body.classList.contains('photo-viewer-open');
 const cellFor=index=>{
  const data=frames[((index%total)+total)%total];
  const cell=document.createElement('div');cell.className='hero-cell';
  const img=new Image();img.decoding='async';img.loading='eager';img.alt=data.alt;img.src=data.src;
  const label=document.createElement('span');label.textContent=data.label;
  cell.append(img,label);return cell;
 };
 const setCounter=()=>{if(counter)counter.textContent='FRAME / '+String((start%total)+1).padStart(3,'0');};
 function plan(){clearTimeout(timer);if(canPlay()&&!busy)timer=setTimeout(step,PERIOD);}
 function step(){
  if(!canPlay()||busy)return;
  busy=true;
  const first=track.firstElementChild;
  if(!first){busy=false;return;}
  const gap=parseFloat(getComputedStyle(track).columnGap||getComputedStyle(track).gap)||0;
  const distance=first.getBoundingClientRect().width+gap;
  let finished=false;
  const settle=()=>{
   if(finished)return;finished=true;
   track.removeEventListener('transitionend',settle);
   track.style.transition='none';
   track.style.transform='translateX(0)';
   track.removeChild(first);
   start+=1;
   track.appendChild(cellFor(start+3));
   setCounter();
   busy=false;plan();
  };
  track.style.transition='transform 480ms cubic-bezier(.22,.61,.36,1)';
  track.style.transform='translateX('+(-distance).toFixed(2)+'px)';
  track.addEventListener('transitionend',settle,{once:true});
  setTimeout(()=>{if(busy)settle();},760);
 }
 const sync=()=>{toggle.hidden=reduced.matches;toggle.textContent=paused?'شغّل العرض':'إيقاف العرض';toggle.setAttribute('aria-pressed',String(paused));plan();};
 toggle.addEventListener('click',()=>{paused=!paused;sync();});
 reduced.addEventListener('change',sync);document.addEventListener('visibilitychange',plan);window.addEventListener('shot-viewer-change',plan);
 if('IntersectionObserver' in window)new IntersectionObserver(([entry])=>{inView=entry.isIntersecting&&entry.intersectionRatio>=.16;plan();},{threshold:[0,.16]}).observe(holder);
 setCounter();sync();
})();

const work=document.querySelector('#work');
work?.addEventListener('click',async e=>{
 const button=e.target.closest('button.portfolio-photo');if(!button)return;
 const section=button.closest('.category');
 const group=[...section.querySelectorAll('button.portfolio-photo')];
 const photos=group.map(btn=>({full:btn.dataset.image,label:btn.querySelector('img')?.alt||'صورة'}));
 const {viewer}=await import('./photo-viewer.js?v=20261216e');viewer().open(photos,group.indexOf(button),button);
});
