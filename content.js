// Loads/refreshes the website content from seed-data.json (shared by `npm run seed` and `npm run refresh-content`)
const data=require('./seed-data.json');
const chk=r=>{if(r.error)throw new Error(r.error.message);return r.data};
module.exports=async function load(sb,{overwrite=false}={}){
 const log=[];
 // country pages
 chk(await sb.from('destinations').upsert(data.destinations,{onConflict:'slug',ignoreDuplicates:!overwrite}));log.push('country pages '+(overwrite?'updated':'added'));
 if(overwrite&&data.hide.length){chk(await sb.from('destinations').update({status:'draft'}).in('slug',data.hide));log.push('hid old pages: '+data.hide.join(', '))}
 // FAQs: swap the five original sample FAQs for the new set
 const {data:cur}=await sb.from('faqs').select('id,question');const have=new Set((cur||[]).map(x=>x.question));
 if(overwrite||!(cur||[]).length){
  const old=(cur||[]).filter(x=>data.oldFaqQuestions.includes(x.question)).map(x=>x.id);if(old.length)chk(await sb.from('faqs').delete().in('id',old));
  const add=data.faqs.filter(f=>!have.has(f.question));if(add.length)chk(await sb.from('faqs').insert(add));log.push('FAQs: '+add.length+' added')}
 // success stories: added as DRAFTS with consent NOT ticked, so nothing goes public until the team confirms permission
 const {data:ss}=await sb.from('stories').select('slug');const sl=new Set((ss||[]).map(x=>x.slug));const ns=data.stories.filter(s=>!sl.has(s.slug));
 if(ns.length)chk(await sb.from('stories').insert(ns));log.push('draft success stories added: '+ns.length);
 chk(await sb.from('settings').upsert(data.settings,{onConflict:'key',ignoreDuplicates:true}));
 return log};
