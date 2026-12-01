(async()=>{const set=(el,v)=>{const p=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;p.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}));};
const ins=[...document.querySelectorAll('input')];set(ins[0],'demo@obihub.app');set(ins[1],'Demo12345!');
[...document.querySelectorAll('div,button')].reverse().find(e=>e.innerText&&e.innerText.trim()==='Giriş yap').click();
await new Promise(r=>setTimeout(r,3000));return location.href})()
