// Emergency password reset for a forgotten admin login. Run on the server:  npm run reset-password
require('dotenv').config();
const readline=require('readline'),{sb}=require('./supabase');
const rl=readline.createInterface({input:process.stdin,output:process.stdout});let mute=false;rl._writeToOutput=s=>{if(!mute)process.stdout.write(s);else if(s.includes('\n'))process.stdout.write('\n')};
const ask=(q,m)=>new Promise(r=>{mute=false;process.stdout.write(q);mute=!!m;rl.question('',a=>{mute=false;r(a.trim())})});
(async()=>{
 const email=(await ask('Admin email: ')).toLowerCase(),pw=await ask('New password (10+ characters, hidden): ',true);
 if(pw.length<10)throw new Error('Password must be at least 10 characters');
 const {data,error}=await sb.auth.admin.listUsers({perPage:1000});if(error)throw error;
 const u=data.users.find(x=>(x.email||'').toLowerCase()===email);if(!u)throw new Error('No user with that email in Supabase Auth');
 const r=await sb.auth.admin.updateUserById(u.id,{password:pw});if(r.error)throw r.error;
 const role=await sb.from('admin_roles').select('role').eq('user_id',u.id).maybeSingle();
 const m=(await ask('Also turn off two-step login for this user? (y/N) ')).toLowerCase();if(m==='y')await sb.from('admin_mfa').delete().eq('user_id',u.id);
 console.log('Password changed for',email+(m==='y'?' (two-step login turned off)':'')+(role.data?'':'  (note: this user has no admin role yet, they still cannot log in to /admin)'));rl.close()})().catch(e=>{console.error('Failed:',e.message);process.exit(1)});
