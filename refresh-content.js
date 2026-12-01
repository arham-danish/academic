// Update an EXISTING site to the new page content:  npm run refresh-content
require('dotenv').config();
const {sb}=require('./supabase');const load=require('./content');
load(sb,{overwrite:true}).then(l=>{console.log(l.join('\n'));console.log('Done.')}).catch(e=>{console.error('Failed:',e.message);process.exit(1)});
