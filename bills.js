// ---------- Bills checklist: tick off each bill as it is paid, month by month ----------
// state.paid = [{id:'<itemId>@<YYYY-MM-DD>', on:'YYYY-MM-DD', amt}] — one entry per bill occurrence marked paid.
// A list with ids so two people in the household ticking bills at once merge cleanly.
// amt is the planned amount when ticked; a later plan-vs-actual feature can let people edit it to what they really paid.
PAGES.push('bills');
let billMonth=0; // months from this month
function billsFor(k){const a=monthAt(k),b=new Date(a.getFullYear(),a.getMonth()+1,0),out=[];
  allItems().filter(i=>i.type==='expense').forEach(i=>occ(i,a,b).forEach(d=>out.push({key:i.id+'@'+fd(d),d,name:i.name,cat:[i.category,acctName(i.acct)].filter(Boolean).join(' · '),who:i.who,amt:r2(amt(i,d)),src:i})));
  state.cards.filter(c=>c.dueDay&&+c.balance>0&&+c.min>0).forEach(c=>{const d=new Date(a.getFullYear(),a.getMonth(),Math.min(+c.dueDay,b.getDate()));
    // skip a card already listed as a recurring expense with the same name
    if(out.some(x=>x.name.toLowerCase()===c.name.toLowerCase()))return;
    out.push({key:'card:'+c.id+'@'+fd(d),d,name:c.name+(c.last4?' ••'+c.last4:'')+' payment',cat:'Credit card minimum',who:'',amt:r2(+c.min),card:true})});
  const P=new Map(state.paid.map(p=>[p.id,p]));out.forEach(x=>x.paid=P.get(x.key)||null);
  return out.sort((x,y)=>x.d-y.d||x.name.localeCompare(y.name))}
function billStats(L){const t=todayD(),paid=L.filter(x=>x.paid),open=L.filter(x=>!x.paid),late=open.filter(x=>x.d<t);
  const sum=a=>r2(a.reduce((s,x)=>s+(x.paid?+x.paid.amt:x.amt),0));return{tot:sum(L),paid,open,late,paidAmt:sum(paid),openAmt:sum(open),lateAmt:sum(late)}}
function renderBills(){const L=billsFor(billMonth),S=billStats(L),t=todayD(),a=monthAt(billMonth);
  $('blMonth').textContent=a.toLocaleDateString(undefined,{month:'long',year:'numeric'});$('blThis').hidden=billMonth===0;
  $('blTiles').innerHTML=tile('Bills this month',money(S.tot),'',`${L.length} bill${L.length===1?'':'s'}`)+tile('Paid',money(S.paidAmt),'inc',`${S.paid.length} of ${L.length}`)
    +tile('Left to pay',money(S.openAmt),S.open.length?'':'inc',S.open.length?`${S.open.length} bill${S.open.length===1?'':'s'}`:'all paid')+tile('Past due',money(S.lateAmt),S.late.length?'exp':'',S.late.length?`${S.late.length} not marked paid`:'nothing late');
  $('blLede').innerHTML=!L.length?'No bills fall in this month. Add bills on the <a href="#recurring">Recurring expenses</a> page.'
    :S.open.length?`You have paid <b>${S.paid.length} of ${L.length}</b> bills in ${a.toLocaleDateString(undefined,{month:'long'})}, with <b>${money(S.openAmt)}</b> still to go.`+(S.late.length?` <span class="exp"><b>${S.late.length}</b> ${S.late.length===1?'is':'are'} past the due date.</span>`:'')
    :`Every bill in ${a.toLocaleDateString(undefined,{month:'long'})} is marked paid (${money(S.paidAmt)}).`;
  $('blMarkDue').hidden=!L.some(x=>!x.paid&&x.d<=t);
  const status=x=>{if(x.paid)return `<span class="tag">Paid${x.paid.on?' '+pd(x.paid.on).toLocaleDateString(undefined,{month:'short',day:'numeric'}):''}</span>`;
    const days=Math.round((x.d-t)/864e5);return days<0?`<span class="pill late">${-days} day${days===-1?'':'s'} late</span>`:days===0?'<span class="pill gold">Due today</span>':days<=7?`<span class="pill">Due in ${days} day${days===1?'':'s'}</span>`:'<span class="sub2">Upcoming</span>'};
  $('blList').innerHTML=L.map(x=>`<tr class="${x.paid?'paidrow':''}"><td class="ck"><input type="checkbox" ${x.paid?'checked':''} onchange="toggleBill('${esc(x.key)}',${x.amt},this.checked)" aria-label="Paid: ${esc(x.name)}"></td>
    <td>${x.d.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'})}</td><td><b>${esc(x.name)}</b><div class="sub2">${esc(x.cat)}</div></td><td>${esc(whoName(x.who))||'<span class="sub2">—</span>'}</td>
    <td class="num">${money(x.paid?+x.paid.amt:x.amt)}</td><td>${status(x)}</td></tr>`).join('')
    +(L.length?`<tr class="total"><th></th><th>Total</th><th></th><th></th><th class="num">${money(S.tot)}</th><th></th></tr>`:'');
  $('blEmpty').hidden=L.length>0}
window.toggleBill=(key,amtv,on)=>{state.paid=state.paid.filter(p=>p.id!==key);if(on)state.paid.push({id:key,on:fd(todayD()),amt:amtv});save()};
$('blPrev').onclick=()=>{billMonth--;renderBills()};$('blNext').onclick=()=>{billMonth++;renderBills()};$('blThis').onclick=()=>{billMonth=0;renderBills()};
$('blMarkDue').onclick=()=>{const t=todayD(),L=billsFor(billMonth).filter(x=>!x.paid&&x.d<=t);if(!L.length)return;
  if(!confirm(`Mark ${L.length} bill${L.length===1?'':'s'} due so far as paid?`))return;L.forEach(x=>state.paid.push({id:x.key,on:fd(t),amt:x.amt}));save()};
// Dashboard tile: what is left this month
function billsDashTile(){const L=billsFor(0);if(!L.length)return '';const S=billStats(L);
  return tile('Bills left this month',money(S.openAmt),S.late.length?'exp':S.open.length?'':'inc',`<a href="#bills">${S.paid.length} of ${L.length} paid</a>`+(S.late.length?` · ${S.late.length} past due`:''))}
EXTRA_RENDER.push(renderBills);DASH_TILES.push(billsDashTile);
