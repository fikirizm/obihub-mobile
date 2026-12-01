const S = process.argv[2], suffix = process.argv[3] || '';
const B = 'http://localhost:8797';
const ev = js => fetch(B + '/eval', { method: 'POST', body: js }).then(r => r.text());
const FIX = `(()=>{if(!document.getElementById('fx')){const s=document.createElement('style');s.id='fx';s.textContent='svg text{font-family:-apple-system,BlinkMacSystemFont,"Helvetica Neue",sans-serif !important;font-weight:600}';document.head.appendChild(s)}return 1})()`;
const scrollTo = (txt, top) => `(()=>{const t=[...document.querySelectorAll('*')].filter(d=>d.innerText&&d.innerText.trim()===${JSON.stringify(txt)}).pop();if(!t)return 'yok';let p=t.parentElement;while(p&&!(p.scrollHeight>p.clientHeight+5&&['auto','scroll'].includes(getComputedStyle(p).overflowY)))p=p.parentElement;if(!p)return 'kap yok';const r=t.getBoundingClientRect();p.scrollTop+=r.top-${top};return 'ok'})()`;
const jobs = JSON.parse(process.argv[4]);
for (const [route, name, txt, top] of jobs) {
  await fetch(B + '/go?u=' + encodeURIComponent('http://localhost:8081/' + route));
  await ev(FIX);
  if (txt) console.log(name, await ev(scrollTo(txt, top)));
  if (name.startsWith('01') && !suffix) console.log('gizle01', await ev(`(()=>{const h=[...document.querySelectorAll('*')].filter(d=>d.innerText&&d.innerText.trim()==='Dikkat isteyenler').pop();let c=h;while(c.parentElement&&!c.parentElement.innerText.includes('Kargolanacak'))c=c.parentElement;const kids=[...c.parentElement.children];kids.slice(kids.indexOf(c)).forEach(k=>k.style.visibility='hidden');return kids.length})()`));
  if (name.startsWith('04')) console.log('gizle', await ev(`(()=>{const h=[...document.querySelectorAll('*')].filter(d=>d.innerText&&d.innerText.trim()==='Yurtiçi Kargo').pop();let c=h;while(c&&c.parentElement&&!(c.parentElement.innerText.includes('başka bir kargo')&&c.parentElement.innerText.includes('Fatura bekliyor')))c=c.parentElement;const kids=[...c.parentElement.children];const i=kids.indexOf(c);kids.slice(i).forEach(k=>{if(k.innerText.includes('Yurtiçi'))k.style.display='none'});return kids.length})()`));
  console.log(name, await fetch(`${B}/shot?t=1800&o=${S}/raw/${name}${suffix}.png`).then(r => r.text()));
}
