require('dotenv').config();
const express=require('express'),helmet=require('helmet'),rateLimit=require('express-rate-limit'),cookieSession=require('cookie-session'),multer=require('multer'),crypto=require('crypto'),path=require('path');
const MISSING=['SESSION_SECRET','SUPABASE_URL','SUPABASE_ANON_KEY','SUPABASE_SERVICE_ROLE_KEY'].filter(k=>!process.env[k]);
if(process.env.SESSION_SECRET&&process.env.SESSION_SECRET.length<24)MISSING.push('SESSION_SECRET (must be 24+ characters)');
if(MISSING.length){const msg='Server is not configured. Missing environment variables: '+MISSING.join(', ');
 if(require.main===module){console.error(msg);process.exit(1)}
 else{console.error(msg);module.exports=(q,s)=>{s.statusCode=503;s.setHeader('Content-Type','text/plain');s.end(msg)};return}}   // on Vercel: show a clear message instead of a 500 crash
const {URL:SB_URL,pub,sb,fresh}=require('./supabase');
const nodemailer=require('nodemailer'),QRCode=require('qrcode');
const TS_ON=!!(process.env.TURNSTILE_SECRET_KEY&&process.env.TURNSTILE_SITE_KEY);
const PROD=process.env.NODE_ENV==='production';
const app=express();app.set('trust proxy',1);
app.use((q,s,n)=>{q.url=q.url.replace(/^\/\.netlify\/functions\/api(?=\/|$)/,'')||'/';n()});   // Netlify Functions path prefix
app.use(helmet({contentSecurityPolicy:{directives:{defaultSrc:["'self'"],scriptSrc:["'self'",...(TS_ON?['https://challenges.cloudflare.com']:[])],scriptSrcAttr:["'none'"],styleSrc:["'self'","https://fonts.googleapis.com"],styleSrcAttr:["'unsafe-inline'"],fontSrc:["https://fonts.gstatic.com"],imgSrc:["'self'","data:",SB_URL],connectSrc:["'self'"],frameSrc:TS_ON?['https://challenges.cloudflare.com']:["'none'"],objectSrc:["'none'"],baseUri:["'self'"],frameAncestors:["'none'"],formAction:["'self'"],upgradeInsecureRequests:null}}}));
app.use(express.json({limit:'100kb',verify:(q,s,b)=>{q.raw=b}}));
app.use(cookieSession({name:'am',keys:[process.env.SESSION_SECRET],httpOnly:true,sameSite:'strict',secure:PROD,maxAge:8*3600*1000}));
// CSRF: SameSite=strict cookie AND a custom header on every write (Meta webhook exempt: it is signature-verified)
app.use('/api',(q,s,n)=>{if(!['GET','HEAD'].includes(q.method)&&q.get('x-requested-with')!=='fetch'&&!q.path.startsWith('/whatsapp'))return s.status(403).json({error:'Bad request'});n()});
const clean=(v,n=5000)=>String(v??'').trim().slice(0,n);
const slugify=s=>clean(s,120).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const log=(q,a,d)=>{sb.from('activity').insert({user:q.session?.email||'public',action:a,detail:clean(d,300)}).then(()=>{},()=>{})};
const dbx=r=>{if(r.error){const dup=r.error.code==='23505',chk=r.error.code==='23514';if(!dup&&!chk)console.error('DB error:',r.error.message);throw Object.assign(new Error(dup?'That web address (slug) is already used by another record. Type a different one in the URL slug field.':chk?'That value is not allowed':'Something went wrong'),{status:dup||chk?400:500})}return r.data};
const wrap=f=>(q,s,n)=>Promise.resolve().then(()=>f(q,s,n)).catch(x=>{const st=x.status||400;if(!x.status&&!/required|URL|Deadline|Invalid|Cannot|Only|No file|Valid|Bad|cannot/.test(x.message))console.error(x);s.status(st).json({error:st>=500?'Something went wrong':x.message})});
// every admin request re-checks the user's CURRENT role in the database (deleted/demoted users lose access immediately)
const need=(...r)=>wrap(async(q,s,n)=>{if(!q.session.uid)return s.status(401).json({error:'Please log in'});
 const d=dbx(await sb.from('admin_roles').select('role').eq('user_id',q.session.uid).maybeSingle());
 if(!d){q.session=null;return s.status(401).json({error:'Please log in'})}q.session.role=d.role;
 if(!r.includes(d.role))return s.status(403).json({error:'Not allowed for your role'});n()});
const ANY=['admin','editor','viewer'],EDIT=['admin','editor'];
// ---------- generic content entities ----------
const E={
 stories:{pk:'id',order:[['id',false]],cols:{slug:'s',name:'s',country:'s',university:'s',programme:'s',achievement:'s',testimonial:'s',image:'p',featured:'b',consent:'b',status:'st'}},
 scholarships:{pk:'id',order:[['id',false]],cols:{name:'s',country:'s',university:'s',funding:'s',level:'s',eligibility:'s',description:'s',deadline:'d',url:'u',featured:'b',status:'st'}},
 faqs:{pk:'id',order:[['sort',true],['id',true]],cols:{category:'s',question:'s',answer:'s',sort:'n',status:'st'}},
 destinations:{pk:'slug',order:[['name',true]],cols:{slug:'s',name:'s',intro:'s',why:'s',uni:'s',prog:'s',ug:'s',pg:'s',entry:'s',tuition:'s',schol:'s',visa:'s',app:'s',status:'st'}}};
const REQ={stories:['name'],scholarships:['name'],faqs:['question','answer'],destinations:['slug','name']};
function pick(t,b){const o={};for(const [k,ty] of Object.entries(E[t].cols)){let v=b[k];
 if(ty==='b')v=!!v;else if(ty==='n')v=parseInt(v)||0;else if(ty==='st')v=v==='published'?'published':'draft';
 else if(ty==='u'){v=clean(v,500);if(v&&!/^https:\/\//.test(v))throw new Error('URL must start with https://')}
 else if(ty==='d'){v=clean(v,10);if(v&&!/^\d{4}-\d{2}-\d{2}$/.test(v))throw new Error('Deadline must be YYYY-MM-DD');v=v||null}
 else if(ty==='p'){v=clean(v,300);if(v&&!v.startsWith(SB_URL+'/storage/v1/object/public/media/'))throw new Error('Invalid image');v=v||null}
 else v=clean(v,k==='slug'?120:5000);o[k]=v}
 for(const k of REQ[t])if(!o[k])throw new Error(k+' is required');
 if(t==='stories'){o.slug=slugify(o.slug||o.name);if(o.status==='published'&&!o.consent)throw new Error('Cannot publish without confirming the student’s consent')}
 if(t==='destinations')o.slug=slugify(o.slug);return o}
const ordered=(qb,e)=>e.order.reduce((a,[c,asc])=>a.order(c,{ascending:asc}),qb);
for(const [t,e] of Object.entries(E)){const base='/api/admin/'+t;
 app.get(base,need(...ANY),wrap(async(q,s)=>s.json(dbx(await ordered(sb.from(t).select('*'),e)))));
 app.post(base,need(...EDIT),wrap(async(q,s)=>{const d=pick(t,q.body);
  if(t==='stories'&&!clean(q.body.slug,120)){const ex=dbx(await sb.from('stories').select('slug').like('slug',d.slug+'%')),used=new Set(ex.map(x=>x.slug));let n=2,sl=d.slug;while(used.has(sl))sl=d.slug+'-'+n++;d.slug=sl}   // same name twice -> name-2, name-3
  dbx(await sb.from(t).insert(d));log(q,'create '+t,d.name||d.question);s.json({ok:1})}));
 app.put(base+'/:id',need(...EDIT),wrap(async(q,s)=>{const d=pick(t,q.body);delete d[e.pk];if(t==='stories')d.updated=new Date().toISOString();
  const r=dbx(await sb.from(t).update(d).eq(e.pk,q.params.id).select(e.pk));if(!r.length)throw Object.assign(new Error('Not found'),{status:404});log(q,'update '+t,d.name||d.question||q.params.id);s.json({ok:1})}));
 app.delete(base+'/:id',need(...EDIT),wrap(async(q,s)=>{dbx(await sb.from(t).delete().eq(e.pk,q.params.id));log(q,'delete '+t,q.params.id);s.json({ok:1})}));}
// ---------- email notification + captcha ----------
const SMTP_ON=!!(process.env.SMTP_HOST&&process.env.SMTP_USER&&process.env.SMTP_PASS&&process.env.NOTIFY_TO);
const port=+(process.env.SMTP_PORT||587),mailer=SMTP_ON?nodemailer.createTransport({host:process.env.SMTP_HOST,port,secure:port===465,auth:{user:process.env.SMTP_USER,pass:process.env.SMTP_PASS}}):null;
const one=v=>String(v||'').replace(/[\r\n]+/g,' ').slice(0,300);
const notify=d=>{if(!mailer)return;mailer.sendMail({from:process.env.MAIL_FROM||process.env.SMTP_USER,to:process.env.NOTIFY_TO,replyTo:d.email,subject:'New enquiry: '+one(d.name),
 text:['A new enquiry was submitted on the Academic Mark website.','','Name: '+one(d.name),'Email: '+one(d.email),'Phone: '+one(d.phone),'Destination: '+one(d.destination),'Level: '+one(d.level),'','Message:',d.message||'(none)','','View it in the admin: Enquiries'].join('\n')}).catch(e=>console.error('Email notification failed:',e.code||e.message))};
async function captchaOk(token,ip){if(!TS_ON)return true;if(!token)return false;try{const r=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({secret:process.env.TURNSTILE_SECRET_KEY,response:String(token).slice(0,2100),remoteip:ip||''})});return !!(await r.json()).success}catch{return false}}
// ---------- public API (uses the public key: Row Level Security limits it to published rows) ----------
const P=express.Router();
P.get('/public',wrap(async(q,s)=>s.json({...Object.fromEntries(dbx(await pub.from('settings').select('key,value')).map(x=>[x.key,x.value])),turnstile:TS_ON?process.env.TURNSTILE_SITE_KEY:''})));
P.get('/stories',wrap(async(q,s)=>s.json(dbx(await pub.from('stories').select('slug,name,country,university,programme,achievement,testimonial,image,featured').eq('status','published').order('featured',{ascending:false}).order('id',{ascending:false})))));
P.get('/stories/:slug',wrap(async(q,s)=>{const r=dbx(await pub.from('stories').select('slug,name,country,university,programme,achievement,testimonial,image').eq('slug',q.params.slug).maybeSingle());r?s.json(r):s.status(404).json({error:'Not found'})}));
P.get('/destinations/:slug',wrap(async(q,s)=>{const r=dbx(await pub.from('destinations').select('*').eq('slug',q.params.slug).maybeSingle());r?s.json(r):s.status(404).json({error:'Not found'})}));
P.get('/scholarships',wrap(async(q,s)=>{const t=new Date().toISOString().slice(0,10);s.json(dbx(await pub.from('scholarships').select('id,name,country,university,funding,level,eligibility,description,deadline,url,featured').order('featured',{ascending:false}).order('deadline',{ascending:true})).map(x=>({...x,closed:!!x.deadline&&x.deadline<t})))}));
P.get('/faqs',wrap(async(q,s)=>s.json(dbx(await pub.from('faqs').select('category,question,answer').order('sort').order('id')))));
P.post('/enquiries',rateLimit({windowMs:15*60*1000,max:5,standardHeaders:true,legacyHeaders:false,message:{error:'Too many requests, please try again later.'}}),wrap(async(q,s)=>{
 const b=q.body||{};if(b.website)return s.json({ok:1}); // honeypot
 const d={name:clean(b.name,120),email:clean(b.email,200),phone:clean(b.phone,30),destination:clean(b.destination,60),level:clean(b.level,40),message:clean(b.message,2000)};
 if(d.name.length<2||!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)||d.phone.length<7||!b.consent)return s.status(400).json({error:'Please enter your name, a valid email, a phone number and tick the consent box.'});
 if(!(await captchaOk(b.captcha,q.ip)))return s.status(400).json({error:'Please complete the spam check and try again.'});
 dbx(await sb.from('enquiries').insert(d));log(q,'enquiry',d.name);notify(d);s.json({ok:1})}));
app.use('/api',P);
// ---------- auth (Supabase Auth checks the password; Supabase stores the hash) ----------
app.post('/api/login',rateLimit({windowMs:15*60*1000,max:10,message:{error:'Too many attempts, try again later.'}}),wrap(async(q,s)=>{
 const email=clean(q.body.email,200).toLowerCase(),password=clean(q.body.password,200);
 const {data,error}=await fresh().auth.signInWithPassword({email,password});if(error||!data?.user)return s.status(401).json({error:'Invalid email or password'});
 const r=dbx(await sb.from('admin_roles').select('role').eq('user_id',data.user.id).maybeSingle());if(!r)return s.status(401).json({error:'Invalid email or password'});
 const m=dbx(await sb.from('admin_mfa').select('enabled').eq('user_id',data.user.id).maybeSingle());
 if(m?.enabled){q.session={pend:data.user.id,email:data.user.email,role:r.role,t:Date.now()};return s.json({mfa:true})}   // password OK, second step still needed
 q.session={uid:data.user.id,email:data.user.email,role:r.role};log(q,'login','');s.json({email:data.user.email,role:r.role})}));
// ---------- two-step login (TOTP authenticator app) ----------
const B32='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const b32=buf=>{let bits='',o='';for(const x of buf)bits+=x.toString(2).padStart(8,'0');for(let i=0;i<bits.length;i+=5)o+=B32[parseInt(bits.slice(i,i+5).padEnd(5,'0'),2)];return o};
const hotp=(key,c)=>{const b=Buffer.alloc(8);b.writeBigUInt64BE(BigInt(c));const h=crypto.createHmac('sha1',key).update(b).digest(),o=h[19]&15;return String((h.readUInt32BE(o)&0x7fffffff)%1000000).padStart(6,'0')};
const totpStep=(key,code,last)=>{const t=Math.floor(Date.now()/30000);for(const d of [-1,0,1]){const st=t+d;if(st>last&&crypto.timingSafeEqual(Buffer.from(hotp(key,st)),Buffer.from(code)))return st}return 0};
const mfaKey=()=>{const k=process.env.MFA_ENCRYPTION_KEY;if(!k||k.length<32)throw new Error('Two-step login is not configured on the server: set MFA_ENCRYPTION_KEY (32+ characters) in .env and restart');return crypto.createHash('sha256').update(k).digest()};
const enc=buf=>{const iv=crypto.randomBytes(12),c=crypto.createCipheriv('aes-256-gcm',mfaKey(),iv),ct=Buffer.concat([c.update(buf),c.final()]);return Buffer.concat([iv,c.getAuthTag(),ct]).toString('base64')};
const dec=str=>{const b=Buffer.from(str,'base64'),d=crypto.createDecipheriv('aes-256-gcm',mfaKey(),b.subarray(0,12));d.setAuthTag(b.subarray(12,28));return Buffer.concat([d.update(b.subarray(28)),d.final()])};
const rh=c=>crypto.createHash('sha256').update(String(c).toLowerCase().replace(/[^a-z0-9]/g,'')).digest('hex');
// returns {ok, update} after checking a 6-digit code OR a one-time recovery code
function checkCode(row,raw){const code=String(raw||'').replace(/\s/g,'');
 if(/^\d{6}$/.test(code)){const st=totpStep(dec(row.secret),code,Number(row.last_step)||0);return st?{ok:true,update:{last_step:st}}:{ok:false}}
 const h=rh(code),list=row.recovery||[];return code.length>=8&&list.includes(h)?{ok:true,update:{recovery:list.filter(x=>x!==h)}}:{ok:false}}
app.post('/api/login/mfa',rateLimit({windowMs:15*60*1000,max:10,message:{error:'Too many attempts, try again later.'}}),wrap(async(q,s)=>{const p=q.session;
 if(!p?.pend||Date.now()-p.t>5*60*1000){q.session=null;return s.status(401).json({error:'Please log in again'})}
 const row=dbx(await sb.from('admin_mfa').select('*').eq('user_id',p.pend).maybeSingle());if(!row?.enabled){q.session=null;return s.status(401).json({error:'Please log in again'})}
 const c=checkCode(row,q.body.code);if(!c.ok)return s.status(401).json({error:'Invalid code'});
 dbx(await sb.from('admin_mfa').update(c.update).eq('user_id',p.pend));
 const r=dbx(await sb.from('admin_roles').select('role').eq('user_id',p.pend).maybeSingle());if(!r){q.session=null;return s.status(401).json({error:'Please log in again'})}
 q.session={uid:p.pend,email:p.email,role:r.role};log(q,'login (2-step)','');s.json({email:p.email,role:r.role})}));
app.post('/api/logout',(q,s)=>{q.session=null;s.json({ok:1})});
app.get('/api/me',need(...ANY),(q,s)=>s.json({email:q.session.email,role:q.session.role}));
// ---------- admin: enquiries, users, settings, stats, uploads ----------
app.get('/api/admin/enquiries',need(...EDIT),wrap(async(q,s)=>s.json(dbx(await sb.from('enquiries').select('*').order('id',{ascending:false})))));
app.put('/api/admin/enquiries/:id',need(...EDIT),wrap(async(q,s)=>{const st=clean(q.body.status,20);if(!['new','contacted','in_progress','converted','closed'].includes(st))throw new Error('Bad status');dbx(await sb.from('enquiries').update({status:st}).eq('id',q.params.id));log(q,'enquiry status',q.params.id+' → '+st);s.json({ok:1})}));
app.delete('/api/admin/enquiries/:id',need('admin'),wrap(async(q,s)=>{dbx(await sb.from('enquiries').delete().eq('id',q.params.id));log(q,'delete enquiry',q.params.id);s.json({ok:1})}));
app.get('/api/admin/enquiries.csv',need(...EDIT),wrap(async(q,s)=>{const rows=dbx(await sb.from('enquiries').select('id,name,email,phone,destination,level,message,status,created').order('id',{ascending:false}));
 const c=v=>{v=String(v??'');if(/^[=+\-@\t\r]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'};log(q,'export enquiries',rows.length);
 s.type('text/csv').set('Content-Disposition','attachment; filename="enquiries.csv"').send(['id,name,email,phone,destination,level,message,status,created',...rows.map(r=>Object.values(r).map(c).join(','))].join('\n'))}));
app.get('/api/admin/whatsapp',need(...EDIT),wrap(async(q,s)=>s.json(dbx(await sb.from('wa_messages').select('*').order('id',{ascending:false}).limit(200)))));
const cnt=async f=>{const r=await f(sb.from.bind(sb));if(r.error)throw Object.assign(new Error('x'),{status:500});return r.count};
app.get('/api/admin/stats',need(...ANY),wrap(async(q,s)=>{const H={count:'exact',head:true},t=new Date().toISOString().slice(0,10);
 const [a,b,c,d,e,f]=await Promise.all([sb.from('stories').select('*',H),sb.from('stories').select('*',H).eq('status','published'),sb.from('destinations').select('*',H),sb.from('scholarships').select('*',H).eq('status','published').or(`deadline.is.null,deadline.gte.${t}`),sb.from('enquiries').select('*',H),sb.from('enquiries').select('*',H).eq('status','new')]);
 for(const r of [a,b,c,d,e,f])if(r.error)throw Object.assign(new Error('x'),{status:500});
 s.json({stories:a.count,published:b.count,destinations:c.count,scholarships:d.count,enquiries:e.count,new:f.count,activity:dbx(await sb.from('activity').select('*').order('id',{ascending:false}).limit(8))})}));
app.get('/api/admin/activity',need('admin'),wrap(async(q,s)=>s.json(dbx(await sb.from('activity').select('*').order('id',{ascending:false}).limit(300)))));
app.get('/api/admin/settings',need(...ANY),wrap(async(q,s)=>s.json(Object.fromEntries(dbx(await sb.from('settings').select('key,value')).map(x=>[x.key,x.value])))));
app.put('/api/admin/settings',need('admin'),wrap(async(q,s)=>{const rows=[];for(const k of ['whatsapp','email','phone','address','hours'])if(k in q.body){let v=clean(q.body[k],200);if(k==='whatsapp')v=v.replace(/\D/g,'');rows.push({key:k,value:v})}
 dbx(await sb.from('settings').upsert(rows,{onConflict:'key'}));log(q,'update settings','');s.json({ok:1})}));
app.get('/api/admin/users',need('admin'),wrap(async(q,s)=>{const roles=dbx(await sb.from('admin_roles').select('user_id,role,created'));const {data,error}=await sb.auth.admin.listUsers({perPage:200});if(error)throw Object.assign(new Error('x'),{status:500});
 s.json(roles.map(r=>({id:r.user_id,email:data.users.find(u=>u.id===r.user_id)?.email||'(unknown)',role:r.role,created:r.created})))}));
app.post('/api/admin/users',need('admin'),wrap(async(q,s)=>{const e=clean(q.body.email,200).toLowerCase(),p=clean(q.body.password,200),r=q.body.role;
 if(!/^[^@\s]+@[^@\s]+$/.test(e)||p.length<10||!ANY.includes(r))throw new Error('Valid email, role and a password of 10+ characters are required');
 const u=await sb.auth.admin.createUser({email:e,password:p,email_confirm:true});if(u.error)throw new Error(u.error.message.slice(0,120));
 const ins=await sb.from('admin_roles').insert({user_id:u.data.user.id,role:r});if(ins.error){await sb.auth.admin.deleteUser(u.data.user.id);throw Object.assign(new Error('x'),{status:500})}
 log(q,'create user',e);s.json({ok:1})}));
app.delete('/api/admin/users/:id',need('admin'),wrap(async(q,s)=>{if(q.params.id===q.session.uid)throw new Error('You cannot delete yourself');const r=await sb.auth.admin.deleteUser(q.params.id);if(r.error)throw Object.assign(new Error('x'),{status:500});log(q,'delete user',q.params.id);s.json({ok:1})}));
app.post('/api/admin/password',need(...ANY),wrap(async(q,s)=>{const cur=clean(q.body.current,200),nx=clean(q.body.next,200);if(nx.length<10)throw new Error('New password must be at least 10 characters');
 const ok=await fresh().auth.signInWithPassword({email:q.session.email,password:cur});if(ok.error)return s.status(400).json({error:'Current password is incorrect'});
 const r=await sb.auth.admin.updateUserById(q.session.uid,{password:nx});if(r.error)throw Object.assign(new Error('x'),{status:500});log(q,'change own password','');s.json({ok:1})}));
app.put('/api/admin/users/:id',need('admin'),wrap(async(q,s)=>{const pw=clean(q.body.password,200);if(pw.length<10)throw new Error('Password must be at least 10 characters');
 const r=await sb.auth.admin.updateUserById(q.params.id,{password:pw});if(r.error)throw Object.assign(new Error('x'),{status:500});log(q,'reset user password',q.params.id);s.json({ok:1})}));
const up=multer({storage:multer.memoryStorage(),limits:{fileSize:5*1024*1024,files:1}});
app.post('/api/admin/upload',need(...EDIT),up.single('file'),wrap(async(q,s)=>{const f=q.file;if(!f)throw new Error('No file');const b=f.buffer;let ext,ct;
 if(b[0]===0xff&&b[1]===0xd8){ext='jpg';ct='image/jpeg'}else if(b.slice(0,4).equals(Buffer.from([0x89,0x50,0x4e,0x47]))){ext='png';ct='image/png'}else if(b.slice(0,4).toString()==='RIFF'&&b.slice(8,12).toString()==='WEBP'){ext='webp';ct='image/webp'}else throw new Error('Only JPG, PNG or WebP images up to 5 MB are allowed');
 const n=crypto.randomBytes(12).toString('hex')+'.'+ext;const r=await sb.storage.from('media').upload(n,b,{contentType:ct,upsert:false});if(r.error){console.error(r.error.message);throw Object.assign(new Error('x'),{status:500})}
 log(q,'upload',n);s.json({url:sb.storage.from('media').getPublicUrl(n).data.publicUrl})}));
app.get('/api/admin/mfa',need(...ANY),wrap(async(q,s)=>{const r=dbx(await sb.from('admin_mfa').select('enabled').eq('user_id',q.session.uid).maybeSingle());s.json({enabled:!!r?.enabled})}));
app.post('/api/admin/mfa/setup',need(...ANY),wrap(async(q,s)=>{mfaKey();const cur=dbx(await sb.from('admin_mfa').select('enabled').eq('user_id',q.session.uid).maybeSingle());if(cur?.enabled)throw new Error('Two-step login is already on. Turn it off first to set it up again.');
 const key=crypto.randomBytes(20);dbx(await sb.from('admin_mfa').upsert({user_id:q.session.uid,secret:enc(key),enabled:false,recovery:[],last_step:0},{onConflict:'user_id'}));
 const url='otpauth://totp/'+encodeURIComponent('Academic Mark:'+q.session.email)+'?secret='+b32(key)+'&issuer='+encodeURIComponent('Academic Mark')+'&digits=6&period=30';
 s.json({qr:await QRCode.toDataURL(url,{margin:1,width:240}),secret:b32(key)})}));
app.post('/api/admin/mfa/enable',need(...ANY),wrap(async(q,s)=>{const row=dbx(await sb.from('admin_mfa').select('*').eq('user_id',q.session.uid).maybeSingle());if(!row||row.enabled)throw new Error('Start the setup first');
 const code=String(q.body.code||'').replace(/\s/g,'');const st=/^\d{6}$/.test(code)?totpStep(dec(row.secret),code,0):0;if(!st)throw new Error('That code is not right. Check your phone’s clock and try again.');
 const codes=Array.from({length:8},()=>{const x=crypto.randomBytes(5).toString('hex');return x.slice(0,5)+'-'+x.slice(5)});
 dbx(await sb.from('admin_mfa').update({enabled:true,last_step:st,recovery:codes.map(rh)}).eq('user_id',q.session.uid));log(q,'turn on two-step login','');s.json({codes})}));
app.post('/api/admin/mfa/disable',need(...ANY),wrap(async(q,s)=>{const row=dbx(await sb.from('admin_mfa').select('*').eq('user_id',q.session.uid).maybeSingle());if(!row?.enabled)throw new Error('Two-step login is not on');
 const ok=await fresh().auth.signInWithPassword({email:q.session.email,password:clean(q.body.password,200)});if(ok.error)return s.status(400).json({error:'Password is incorrect'});
 if(!checkCode(row,q.body.code).ok)return s.status(400).json({error:'That code is not right'});
 dbx(await sb.from('admin_mfa').delete().eq('user_id',q.session.uid));log(q,'turn off two-step login','');s.json({ok:1})}));
app.delete('/api/admin/users/:id/mfa',need('admin'),wrap(async(q,s)=>{dbx(await sb.from('admin_mfa').delete().eq('user_id',q.params.id));log(q,'reset two-step login',q.params.id);s.json({ok:1})}));
// ---------- WhatsApp Cloud API webhook (inactive until env vars are set) ----------
app.get('/api/whatsapp/webhook',(q,s)=>{const t=process.env.WHATSAPP_VERIFY_TOKEN;if(!t)return s.status(503).send('WhatsApp API not configured');q.query['hub.mode']==='subscribe'&&q.query['hub.verify_token']===t?s.send(String(q.query['hub.challenge']).slice(0,100)):s.sendStatus(403)});
app.post('/api/whatsapp/webhook',wrap(async(q,s)=>{const sec=process.env.WHATSAPP_APP_SECRET;if(!sec)return s.status(503).end();
 const sig=Buffer.from(q.get('x-hub-signature-256')||''),exp=Buffer.from('sha256='+crypto.createHmac('sha256',sec).update(q.raw||'').digest('hex'));
 if(sig.length!==exp.length||!crypto.timingSafeEqual(sig,exp))return s.sendStatus(403);
 const rows=[];for(const en of q.body.entry||[])for(const c of en.changes||[])for(const m of c.value?.messages||[])rows.push({wa_id:clean(m.id,100),contact:clean(m.from,30),body:clean(m.text?.body,2000)});
 if(rows.length)await sb.from('wa_messages').upsert(rows,{onConflict:'wa_id',ignoreDuplicates:true});s.sendStatus(200)}));
// ---------- static ----------
app.get('/admin',(q,s)=>s.sendFile(path.join(__dirname,'public','admin.html')));
app.use(express.static(path.join(__dirname,'public')));
app.use('/api',(q,s)=>s.status(404).json({error:'Not found'}));
app.use((e,q,s,n)=>{console.error(e);s.status(500).json({error:'Something went wrong'})});
if(require.main===module){app.listen(process.env.PORT||3000,()=>{console.log('Academic Mark running on http://localhost:'+(process.env.PORT||3000));console.log('Email notifications: '+(SMTP_ON?'ON':'off (set SMTP_* and NOTIFY_TO in .env)')+' | Captcha: '+(TS_ON?'ON':'off (set TURNSTILE_* in .env)')+' | Two-step login: '+(process.env.MFA_ENCRYPTION_KEY?.length>=32?'available':'not configured (set MFA_ENCRYPTION_KEY)'))});}
module.exports=app;
