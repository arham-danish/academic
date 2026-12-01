// Run once after creating the tables:  npm run seed
require('dotenv').config();
const {sb}=require('./supabase');const load=require('./content');
(async()=>{
 const chk=r=>{if(r.error)throw new Error(r.error.message);return r.data};
 console.log((await load(sb,{overwrite:false})).join('\n'));
 const {count:n}=await sb.from('admin_roles').select('*',{count:'exact',head:true});
 if(!n){const email=(process.env.ADMIN_EMAIL||'').toLowerCase(),password=process.env.ADMIN_PASSWORD||'';
  if(!email||password.length<10)throw new Error('Set ADMIN_EMAIL and an ADMIN_PASSWORD of 10+ characters in .env to create the first admin');
  const u=await sb.auth.admin.createUser({email,password,email_confirm:true});if(u.error)throw new Error(u.error.message);
  chk(await sb.from('admin_roles').insert({user_id:u.data.user.id,role:'admin'}));console.log('First admin created:',email)}
 console.log('Seed complete.')})().catch(e=>{console.error('Seed failed:',e.message);process.exit(1)});
