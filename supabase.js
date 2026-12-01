const {createClient}=require('@supabase/supabase-js');
const URL=process.env.SUPABASE_URL,ANON=process.env.SUPABASE_ANON_KEY,SERVICE=process.env.SUPABASE_SERVICE_ROLE_KEY;
if(!URL||!ANON||!SERVICE){console.error('Missing SUPABASE_URL, SUPABASE_ANON_KEY or SUPABASE_SERVICE_ROLE_KEY in .env');process.exit(1)}
const opt={auth:{persistSession:false,autoRefreshToken:false}};
module.exports={
 URL,
 pub:createClient(URL,ANON,opt),            // public key: can only read published rows (enforced by RLS)
 sb:createClient(URL,SERVICE,opt),          // service key: SERVER ONLY, never sent to browsers
 fresh:()=>createClient(URL,ANON,opt)};     // throwaway client used for password checks
