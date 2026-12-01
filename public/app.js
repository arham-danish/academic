(async()=>{
const $=s=>document.querySelector(s),$$=s=>[].slice.call(document.querySelectorAll(s)),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const api=u=>fetch('/api/'+u).then(r=>r.ok?r.json():Promise.reject(r));
let S={};try{S=await api('public')}catch(e){}
if(S.turnstile){const sc=document.createElement('script');sc.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';sc.async=true;sc.onload=()=>window.turnstile&&window.turnstile.render('#ts',{sitekey:S.turnstile});document.head.appendChild(sc)}
const WA=(S.whatsapp||'923347883368').replace(/\D/g,''),wa=t=>'https://wa.me/'+WA+'?text='+encodeURIComponent(t);
$$('a[href*="wa.me/"]').forEach(a=>a.href=a.href.replace(/wa\.me\/\d*/,'wa.me/'+WA));
// contact details (WhatsApp / office / hours)
const lines=[['WhatsApp','<a href="'+wa('Hello Academic Mark')+'" target="_blank" rel="noopener">+'+esc(WA)+'</a>'],S.address&&['Office',esc(S.address)],S.hours&&['Hours',esc(S.hours)],S.phone&&['Phone',esc(S.phone)],S.email&&['Email','<a href="mailto:'+esc(S.email)+'">'+esc(S.email)+'</a>']].filter(Boolean);
const fu=$('#fu');if(fu)fu.innerHTML=lines.map(l=>'<b>'+l[0]+':</b> '+l[1]).join(' &nbsp;·&nbsp; ');
const pc=$('#pcm');if(pc&&S.email)pc.innerHTML='at <a href="mailto:'+esc(S.email)+'">'+esc(S.email)+'</a> or via WhatsApp';
const dt=new Date().toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'});['lu','lu2'].forEach(i=>{const e=document.getElementById(i);if(e)e.textContent=dt});
// ---- stories + testimonials ----
let stories=[];try{stories=await api('stories')}catch(e){}
const meta=s=>[s.university,s.country].filter(Boolean).map(esc).join(' · ');
const card=s=>'<a class="cd" href="#story-'+esc(s.slug)+'" style="text-decoration:none;color:inherit"><div class="iw">'+(s.image?'<img alt="'+esc(s.name)+'" src="'+esc(s.image)+'" loading="lazy">':'<div class="np">'+esc(s.name.slice(0,1))+'</div>')+(s.country?'<span class="bd">'+esc(s.country)+'</span>':'')+'</div><div style="padding:14px 16px 18px"><b style="display:block;color:#092344;font-size:16px">'+esc(s.name)+'</b><span style="color:#3a68b0;font-size:13.5px">'+esc(s.university||'')+'</span>'+(s.achievement?'<div class="meta" style="margin-top:6px;color:#24344D;font-size:13.5px">'+esc(s.achievement.slice(0,110))+'</div>':'')+(s.testimonial?'<div class="meta" style="margin-top:8px;color:#24344D;font-size:13.5px">“'+esc(s.testimonial.slice(0,90))+(s.testimonial.length>90?'…':'')+'”</div>':'')+'</div></a>';
const tq=s=>'<div class="tq"><blockquote>“'+esc(s.testimonial)+'”</blockquote><div class="who">'+(s.image?'<img alt="" src="'+esc(s.image)+'" loading="lazy">':'')+'<div><b>'+esc(s.name)+'</b>'+meta(s)+'</div></div></div>';
const none='<p class="empty2">Nothing to show here yet. Check back soon.</p>';
const countries=list=>[...new Set(list.map(s=>s.country).filter(Boolean))].sort();
function wire(selId,list,gridId,render){const sel=$(selId),grid=$(gridId);if(!sel||!grid)return;countries(list).forEach(c=>{const o=document.createElement('option');o.textContent=c;sel.appendChild(o)});
 const draw=()=>{const r=list.filter(s=>!sel.value||s.country===sel.value);grid.innerHTML=r.length?r.map(render).join(''):none};sel.addEventListener('change',draw);draw()}
const hs=$('#hstories');if(hs)hs.innerHTML=stories.length?stories.slice(0,3).map(card).join(''):'<p class="empty2">Our success stories will appear here soon.</p>';
const withT=stories.filter(s=>s.testimonial);
if(withT.length){const ts=$('#htsec');if(ts)ts.hidden=false;const ht=$('#htest');if(ht)ht.innerHTML=withT.slice(0,3).map(tq).join('')}
wire('#sf',stories,'#sgrid',card);wire('#tf',withT,'#tgrid',tq);
async function story(){const m=location.hash.match(/^#story-(.+)$/);if(!m)return;try{const s=await api('stories/'+encodeURIComponent(m[1]));
 const i=$('#sdi');i.hidden=!s.image;if(s.image){i.src=s.image;i.alt=s.name}$('#sdn').textContent=s.name;$('#sdu').textContent=[s.university,s.country].filter(Boolean).join(' · ');
 $('#sdp').innerHTML=s.programme?'<b>Programme:</b> '+esc(s.programme):'';$('#sda').innerHTML=s.achievement?'<b>Achievement:</b> '+esc(s.achievement):'';const q=$('#sdq');q.hidden=!s.testimonial;q.textContent=s.testimonial?'“'+s.testimonial+'”':'';document.title=s.name+' – Academic Mark'}catch(e){location.hash='success-stories'}}
// ---- country pages ----
const the=n=>['UK','USA','UAE'].indexOf(n)>-1?'the '+n:n;
async function dest(){const m=location.hash.match(/^#destination-(.+)$/);if(!m)return;try{const d=await api('destinations/'+encodeURIComponent(m[1])),T=the(d.name);
 $('#dn').textContent='Study in '+T+' from Pakistan';const f=document.querySelector('.fl a[data-slug="'+m[1]+'"] svg');$('#dfl').innerHTML=f?f.outerHTML:'';$('#dp').textContent=d.intro||'';
 document.title='Study in '+T+' from Pakistan – Academic Mark';const md=document.querySelector('meta[name=description]');if(md)md.content='Thinking of studying in '+T+'? Get help with universities, scholarships and your student visa. Free first consultation.';
 const lines=x=>(x||'').split('\n').map(l=>l.trim()).filter(Boolean),ul=x=>{const l=lines(x);return l.length>1?'<ul>'+l.map(a=>'<li>'+esc(a)+'</li>').join('')+'</ul>':l.length?'<p>'+esc(l[0])+'</p>':''};
 const faqs=lines(d.prog).map(l=>l.split('|')).filter(p=>p.length>1).map(p=>'<details class="fq"><summary>'+esc(p[0].trim())+'</summary><p>'+esc(p.slice(1).join('|').trim())+'</p></details>').join('');
 const secs=[['Why study in '+T,ul(d.why)],['How we help',ul(d.app)],['Costs',ul(d.tuition)],['Scholarships',ul(d.schol)],['Visa and working while you study',ul(d.visa)],[d.name+' FAQs',faqs]].filter(s=>s[1]);
 $('#dsecs').innerHTML=secs.length?secs.map(s=>'<div class="dsec2"><h2>'+s[0]+'</h2>'+s[1]+'</div>').join(''):'<div class="dsec2"><p>Full details for '+esc(T)+' are being prepared. <a href="#consultation">Book a free consultation</a> and we will talk you through your options.</p></div>'}catch(e){location.hash='study-abroad'}}
addEventListener('hashchange',()=>{story();dest()});story();dest();
// ---- scholarship listings (only shown when some are published) ----
let sch=[];try{sch=await api('scholarships')}catch(e){}
function rs(){const c=$('#fc').value,l=$('#fl').value,box=$('#sl');
 const r=sch.filter(x=>(!c||(x.country||'').toLowerCase()===c.toLowerCase())&&(!l||(x.level||'').toLowerCase()===l.toLowerCase()));
 box.innerHTML=r.length?r.map(x=>'<div class="sc2"><h3>'+esc(x.name)+(x.closed?'<span class="cl">Closed</span>':'')+'</h3><p>'+[x.country,x.university,x.level].filter(Boolean).map(esc).join(' · ')+'</p>'+(x.funding?'<p><b>Funding:</b> '+esc(x.funding)+'</p>':'')+(x.eligibility?'<p><b>Eligibility:</b> '+esc(x.eligibility)+'</p>':'')+(x.description?'<p>'+esc(x.description)+'</p>':'')+(x.deadline?'<p><b>Deadline:</b> '+esc(x.deadline)+'</p>':'')+(x.url?'<p><a href="'+esc(x.url)+'" target="_blank" rel="noopener noreferrer">Official application page →</a></p>':'')+'</div>').join(''):'<div class="sc2">No scholarships match these filters.</div>'}
if(sch.length){$('#slsec').hidden=false;$('#fc').addEventListener('change',rs);$('#fl').addEventListener('change',rs);rs()}
// ---- FAQs (database version replaces the built-in copy) ----
try{const f=await api('faqs');if(f.length)$('#fa').innerHTML=f.map(x=>'<details class="fq"><summary>'+(x.category?'<small>'+esc(x.category)+'</small>':'')+esc(x.question)+'</summary><p>'+esc(x.answer)+'</p></details>').join('')}catch(e){}
// ---- consultation form ----
const form=$('#cf');form.addEventListener('submit',async e=>{e.preventDefault();const d=Object.fromEntries(new FormData(form)),er=$('#ce'),b=form.querySelector('.sub');er.hidden=true;
 if(!d.name.trim()||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)||d.phone.trim().length<7){er.textContent='Please enter your name, a valid email and a phone number.';er.hidden=false;return}
 if(!d.consent){er.textContent='Please tick the consent box so we can contact you.';er.hidden=false;return}
 const tok=(form.querySelector('[name="cf-turnstile-response"]')||{}).value||'';if(S.turnstile&&!tok){er.textContent='Please complete the spam check.';er.hidden=false;return}
 b.disabled=true;try{const r=await fetch('/api/enquiries',{method:'POST',headers:{'Content-Type':'application/json','X-Requested-With':'fetch'},body:JSON.stringify({name:d.name,email:d.email,phone:d.phone,destination:d.dest,level:d.level,message:(d.time?'[Best time: '+d.time+'] ':'')+(d.msg||''),website:d.website,captcha:tok,consent:true})});const j=await r.json();if(!r.ok)throw new Error(j.error||'Error');
  $('#ct').textContent='Your enquiry has been received. Our team will contact you soon.';form.hidden=true;document.querySelector('.cside').hidden=true;$('#cok').hidden=false;window.scrollTo(0,0)}catch(x){er.textContent=x.message||'Could not send. Please try WhatsApp instead.';er.hidden=false;b.disabled=false;if(window.turnstile)try{window.turnstile.reset()}catch(y){}}});
})();
