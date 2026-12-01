(function(){
var V=[].slice.call(document.querySelectorAll('main[data-v]')),n=document.getElementById('n'),mb=document.getElementById('mb');
var T={home:'Academic Mark – Study abroad, minus the stress',about:'About Us – Academic Mark',services:'Services – Academic Mark',visa:'Student Visa Support – Academic Mark','study-abroad':'Study Abroad from Pakistan – Academic Mark',scholarships:'Scholarships for Pakistani Students – Academic Mark','success-stories':'Success Stories – Academic Mark',testimonials:'Testimonials – Academic Mark',consultation:'Free Consultation – Academic Mark',faq:'FAQ – Academic Mark',privacy:'Privacy Policy – Academic Mark',terms:'Terms and Conditions – Academic Mark'};
function route(){
  var k=location.hash.slice(1)||'home',v=k.indexOf('destination-')===0?'destination':k.indexOf('story-')===0?'story':k;
  var el=V.filter(function(x){return x.dataset.v===v})[0],anchor=null;
  if(!el){anchor=document.getElementById(k);el=V[0];v='home'}
  V.forEach(function(x){x.hidden=x!==el});
  if(anchor)anchor.scrollIntoView();else window.scrollTo(0,0);
  var nk=v==='destination'?'study-abroad':v==='story'?'success-stories':v;
  [].forEach.call(document.querySelectorAll('#m li'),function(l){l.classList.toggle('on',l.dataset.go===nk)});
  n.classList.remove('open');mb.textContent='☰';mb.setAttribute('aria-expanded','false');document.body.style.overflow='';
  n.dataset.page=v;n.classList.toggle('fx',v!=='home'||window.scrollY>60);
  if(T[v])document.title=T[v];
}
mb.addEventListener('click',function(){var o=n.classList.toggle('open');mb.textContent=o?'✕':'☰';mb.setAttribute('aria-expanded',o);document.body.style.overflow=o?'hidden':''});
window.addEventListener('hashchange',route);
window.addEventListener('scroll',function(){n.classList.toggle('fx',n.dataset.page!=='home'||window.scrollY>60)},{passive:true});
route();
})();
