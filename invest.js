// ---------- Retirement & investing: accounts that grow, and a long-range forecast past the 24-month projection ----------
// state.invest = [{id,name,type,who,balance,asOf,contrib (you add per month),match (employer per month),growth (% a year),fromChecking,note}]
// state.retire = {age, retireAge, inflation (% a year), withdraw (% a year, the safe withdrawal rate)}
// Contributions marked fromChecking become a monthly expense on Recurring expenses / projection / bills (ids 'inv:<id>'), like home loans.
PAGES.push('retire');
const INV_TYPES={k401:'401(k) / 403(b)',ira:'Traditional IRA',roth:'Roth IRA',brokerage:'Brokerage',hsa:'HSA',other:'Other'};
const RET_DEF={age:'',retireAge:67,inflation:2.5,withdraw:4};
const retireCfg=()=>({...RET_DEF,...(state.retire||{})});
let invEditing=null;
function investItems(){const t=todayD(),first=fd(new Date(t.getFullYear(),t.getMonth()+1,1)),R=retireCfg(),yrs=+R.age&&+R.retireAge>+R.age?+R.retireAge-+R.age:0;
  return (state.invest||[]).filter(v=>v.fromChecking&&+v.contrib>0).map(v=>({id:'inv:'+v.id,invest:v.id,type:'expense',name:v.name+' contribution',amount:r2(+v.contrib),category:'Savings & investing',who:v.who||'both',freq:'monthly',date:first,
    end:yrs?fd(new Date(t.getFullYear()+yrs,t.getMonth(),1)):'',note:INV_TYPES[v.type]||''}))}
const investTotal=()=>r2((state.invest||[]).reduce((s,v)=>s+(+v.balance||0),0));
// Year-by-year forecast: investments grow monthly with contributions until retirement; cash follows the real projection month by month.
function forecast(){const R=retireCfg(),age=+R.age||0,years=age&&+R.retireAge>age?Math.min(50,+R.retireAge-age):30,months=years*12,t=todayD();
  const P=projectMonths(allItems(),spendable(),months,true),V=(state.invest||[]).map(v=>({b:+v.balance||0,g:(+v.growth||0)/100/12,c:(+v.contrib||0)+(+v.match||0)}));
  const rows=[];let contribY=0,growY=0;
  for(let m=0;m<months;m++){V.forEach(v=>{const g=v.b*v.g;v.b+=g+v.c;growY+=g;contribY+=v.c});
    if((m+1)%12===0){const y=(m+1)/12,inv=V.reduce((s,v)=>s+v.b,0),infl=Math.pow(1+(+R.inflation||0)/100,y);
      rows.push({y,year:t.getFullYear()+y,age:age?age+y:null,contrib:contribY,grow:growY,inv,invReal:inv/infl,cash:P[m].bal,infl});contribY=growY=0}}
  return{R,years,rows,age}}
// The forecast runs hundreds of months, so it is only worked out while this page is open.
const pageOpen=name=>!document.querySelector(`main.page[data-page="${name}"]`).hidden;
function renderRetire(){if(!pageOpen('retire'))return;const L=state.invest||[],R=retireCfg(),tot=investTotal(),mo=L.reduce((s,v)=>s+(+v.contrib||0)+(+v.match||0),0);
  ['rtAge','rtRetire','rtInfl','rtWd'].forEach((f,i)=>{const k=['age','retireAge','inflation','withdraw'][i];if(document.activeElement!==$(f))$(f).value=R[k]??''});
  const F=forecast(),last=F.rows[F.rows.length-1]||null,inc=last?last.invReal*(+R.withdraw||0)/100/12:0;
  $('rtTiles').innerHTML=tile('Invested today',money(tot),'',`${L.length} account${L.length===1?'':'s'}`)+tile('Going in each month',money(mo),'inc','you plus employer')
    +(last?tile(F.age?`At ${F.age+F.years}`:`In ${F.years} years`,money0(last.inv),'',`about ${money0(last.invReal)} in today’s dollars`)+tile('Income it could pay',money0(inc)+'/mo','inc',`${R.withdraw}% a year, today’s dollars`):'');
  $('rtLede').innerHTML=!L.length?'Add your 401(k), IRA, HSA or brokerage accounts to see where they could be by retirement, alongside your cash.'
    :`You have <b>${money(tot)}</b> invested with <b>${money(mo)}</b> going in each month. At the growth rates you entered that becomes about <b>${money0(last.inv)}</b> ${F.age?`by age ${F.age+F.years}`:`in ${F.years} years`} (${money0(last.invReal)} in today’s dollars), enough for roughly <b>${money0(inc)} a month</b> at a ${R.withdraw}% withdrawal rate.`+(F.age?'':' Add your age below to forecast to your retirement age.');
  $('rtList').innerHTML=L.map(v=>`<tr><td><b>${esc(v.name)}</b>${v.fromChecking?' <span class="pill gold">in bills</span>':''}${v.note?`<div class="sub2">${esc(v.note)}</div>`:''}</td><td>${INV_TYPES[v.type]||''}</td><td>${esc(whoName(v.who))||'<span class="sub2">—</span>'}</td>
    <td class="num">${money(+v.balance||0)}</td><td class="num">${money(+v.contrib||0)}${+v.match?`<div class="sub2">+ ${money(+v.match)} match</div>`:''}</td><td class="num">${(+v.growth||0)}%</td><td><button class="link" onclick="openInvest('${v.id}')">Edit</button><button class="link" onclick="delInvest('${v.id}')">Delete</button></td></tr>`).join('')
    +(L.length>1?`<tr class="total"><th>Total</th><th></th><th></th><th class="num">${money(tot)}</th><th class="num">${money(mo)}</th><th></th><th></th></tr>`:'');
  $('rtEmpty').hidden=L.length>0;
  const k4=state.salaries.filter(s=>+s.salary>0&&s.state&&(+s.k401Pct||+s.k401Amt)).map(s=>{const e=payEst(s);return `${esc(payName(s))} puts about <b>${money(e.year_.k401/12)}</b> a month into a 401(k)`});
  $('rtHint401').innerHTML=k4.length?k4.join('; ')+' (from Take-home pay). Use that as the monthly amount for that account; leave "comes out of checking" off since it is taken before your paycheck.':'401(k) and HSA payroll money is taken before your paycheck, so leave "comes out of checking" off for those.';
  const cs=getComputedStyle(document.documentElement),rows=F.rows;
  $('rtChart').innerHTML=rows.length?lineChart({labels:rows.map(r=>F.age?'Age '+r.age:String(r.year)),series:[{name:'Investments',color:cs.getPropertyValue('--mint-2').trim(),vals:rows.map(r=>r.inv),width:3},{name:'Investments in today’s $',color:cs.getPropertyValue('--mint-2').trim(),vals:rows.map(r=>r.invReal),dash:'6 4',width:2},{name:'Cash (from your projection)',color:cs.getPropertyValue('--ink').trim(),vals:rows.map(r=>r.cash)}],aria:'Long-range forecast'}):'';
  $('rtTable').innerHTML=rows.map(r=>`<tr><td>${r.year}${r.age?` <span class="sub2">age ${r.age}</span>`:''}</td><td class="num">${money0(r.contrib)}</td><td class="num inc">${money0(r.grow)}</td><td class="num"><b>${money0(r.inv)}</b></td><td class="num">${money0(r.invReal)}</td><td class="num ${r.cash<0?'exp':''}">${money0(r.cash)}</td></tr>`).join('');
  $('rtFc').hidden=!rows.length||!L.length&&!allItems().length}
function resetInvForm(){invEditing=null;$('ivForm').reset();whoOptions($('ivWho'));$('ivWho').value='both';$('ivGrowth').value=6;$('ivDate').value=fd(new Date());$('ivType').value='k401';$('ivChecking').checked=false;delete $('ivChecking').dataset.touched;
  $('ivSave').textContent='Add account';$('ivTitle').textContent='Add an investment or retirement account';$('ivCancel').hidden=true}
$('ivType').onchange=()=>{if(!$('ivChecking').dataset.touched)$('ivChecking').checked=['ira','roth','brokerage'].includes($('ivType').value)};$('ivChecking').onchange=()=>$('ivChecking').dataset.touched=1;
window.openInvest=id=>{const v=(state.invest||[]).find(x=>x.id===id);if(!v)return;location.hash='retire';invEditing=id;whoOptions($('ivWho'));
  $('ivName').value=v.name;$('ivType').value=v.type;$('ivWho').value=v.who||'both';$('ivBal').value=v.balance;$('ivDate').value=v.asOf||'';$('ivContrib').value=v.contrib||'';$('ivMatch').value=v.match||'';$('ivGrowth').value=v.growth??6;$('ivChecking').checked=!!v.fromChecking;$('ivChecking').dataset.touched=1;$('ivNote').value=v.note||'';
  $('ivSave').textContent='Save changes';$('ivTitle').textContent='Edit '+v.name;$('ivCancel').hidden=false;setTimeout(()=>$('ivForm').scrollIntoView({behavior:'smooth'}),50)};
window.delInvest=id=>{const v=state.invest.find(x=>x.id===id);if(confirm(`Delete "${v.name}"?`)){state.invest=state.invest.filter(x=>x.id!==id);if(invEditing===id)resetInvForm();save()}};
$('ivForm').onsubmit=e=>{e.preventDefault();const n=x=>x===''?'':r2(+x);const v={id:invEditing||newId('v'),name:$('ivName').value.trim(),type:$('ivType').value,who:$('ivWho').value,balance:r2(+$('ivBal').value||0),asOf:$('ivDate').value,
    contrib:n($('ivContrib').value),match:n($('ivMatch').value),growth:$('ivGrowth').value===''?6:+$('ivGrowth').value,fromChecking:$('ivChecking').checked,note:$('ivNote').value.trim()};
  if(invEditing)state.invest=state.invest.map(x=>x.id===invEditing?v:x);else state.invest.push(v);resetInvForm();save()};
$('ivCancel').onclick=resetInvForm;
$('rtForm').oninput=()=>{clearTimeout(window._rtT);window._rtT=setTimeout(()=>{const g=f=>$(f).value===''?'':+$(f).value;state.retire={age:g('rtAge'),retireAge:g('rtRetire'),inflation:g('rtInfl'),withdraw:g('rtWd')};save()},500)};
$('rtForm').onsubmit=e=>e.preventDefault();
EXTRA_RENDER.push(renderRetire);resetInvForm();
window.addEventListener('hashchange',()=>{if(location.hash==='#retire')renderRetire()});
