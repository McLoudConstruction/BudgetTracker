// ---------- Recurring expenses: change an amount from a date, cancel, and what each calendar year really cost ----------
// Price history lives on the item: `amount` (and `monthly` for seasonal bills) is the newest price, and
//   was:[{until:'YYYY-MM-DD', amount, monthly?}] holds earlier prices, oldest first. A price applies to charges before its `until`.
// Canceling sets canceled:'YYYY-MM-DD' and end to the same date (so every page stops at `end`); endWas keeps the old end date for undo.
// rateOn(), running() and activeIn() are in app.js because the totals there use them.

// The same history as steps: [{from:'' (the start), amount, monthly}, {from:'YYYY-MM-DD', ...}, ...]
function priceSteps(i){const W=i.was||[];return[...W,{amount:i.amount,monthly:i.monthly}].map((w,k)=>({from:k?W[k-1].until:'',amount:+w.amount,monthly:w.monthly||null}))}
function withSteps(i,S){const L=S[S.length-1],o={...i,amount:L.amount};delete o.was;delete o.monthly;if(L.monthly)o.monthly=L.monthly;
  if(S.length>1)o.was=S.slice(0,-1).map((s,k)=>({until:S[k+1].from,amount:s.amount,...(s.monthly?{monthly:s.monthly}:{})}));return o}
// New price for charges on or after `from`. Later price changes already on the item stay. Seasonal months are scaled to the new average.
function changeAmount(i,amount,from){const f=from<=i.date?'':from,S=priceSteps(i),prev=S.filter(s=>s.from<=f).pop();
  const avg=prev.monthly?Season.average(prev.monthly):0,monthly=prev.monthly?prev.monthly.map(v=>avg?r2(v/avg*amount):amount):null;
  return withSteps(i,S.filter(s=>s.from!==f).concat([{from:f,amount,monthly}]).sort((a,b)=>a.from.localeCompare(b.from)))}
function cancelItem(i,on){return{...i,canceled:on,end:on,endWas:i.canceled?i.endWas||'':i.end||''}}
function uncancelItem(i){const o={...i,end:i.endWas||''};delete o.canceled;delete o.endWas;return o}
// Charges in a calendar year, at the price of each date. to: optional last day to count.
function yearCharges(i,y,to){const b=new Date(y,11,31),D=occ(i,new Date(y,0,1),to&&to<b?to:b);return{n:D.length,sum:r2(D.reduce((s,d)=>s+amt(i,d),0)),last:D[D.length-1]}}
const priceNote=i=>{const S=priceSteps(i),t=fd(todayD()),k=S.filter(s=>s.from<=t).length-1,out=[];
  if(k>0)out.push(`was ${money(S[k-1].amount)} until ${nice(S[k].from)}`);if(S[k+1]&&(!i.end||S[k+1].from<=i.end))out.push(`${money(S[k+1].amount)} from ${nice(S[k+1].from)}`);return out.map(x=>`<div class="sub2">${x}</div>`).join('')};

// ---- change amount / cancel panel ----
let act=null; // {id, kind:'amount'|'cancel'}
const actItem=()=>act&&state.items.find(x=>x.id===act.id);
window.openAct=(id,kind)=>{const i=state.items.find(x=>x.id===id);if(!i)return;act={id,kind};$('actDate').value=fd(todayD());$('actAmt').value='';renderAct();
  $('actSec').scrollIntoView({behavior:'smooth',block:'center'});$(kind==='amount'?'actAmt':'actDate').focus({preventScroll:true})};
const closeAct=()=>{act=null;renderAct()};
function renderAct(){const i=actItem();$('actSec').hidden=!i;if(!i){act=null;return}const am=act.kind==='amount';
  $('actTitle').textContent=(am?'Change amount: ':'Cancel: ')+i.name;$('actAmtWrap').hidden=!am;$('actAmt').required=am;
  $('actAmtLbl').textContent=i.monthly?'New average bill ($)':'New amount ($)';$('actAmt').placeholder=rateOn(i,todayD()).amount;
  $('actDateLbl').textContent=am?'New amount starts':'Cancel date';$('actSave').textContent=am?'Save new amount':'Cancel this expense';
  const S=priceSteps(i);$('actHist').hidden=!am||S.length<2;
  $('actHist').innerHTML=S.map((s,k)=>`<li>${money(s.amount)} ${k?'from '+nice(s.from):'at the start'}${k?` <button type="button" class="link" onclick="dropPrice('${s.from}')">Remove</button>`:''}</li>`).join('');previewAct()}
// What saving would do, or why it can't be saved
function tryAct(){const i=actItem(),on=$('actDate').value;if(!i||!on)return{};
  if(act.kind==='amount'){const v=parseFloat($('actAmt').value);if(isNaN(v)||v<0)return{};
    if(i.end&&on>i.end)return{err:`${i.name} ends ${nice(i.end)}, before that date.`};return{next:changeAmount(i,r2(v),on)}}
  if(on<i.date)return{err:`${i.name} starts ${nice(i.date)}, after that date. If it never started, delete it instead.`};
  if(i.end&&!i.canceled&&on>i.end)return{err:`${i.name} already ends ${nice(i.end)}.`};
  return{next:cancelItem(i,on)}}
function previewAct(){const{next,err}=tryAct(),on=$('actDate').value;$('actMsg').classList.toggle('exp',!!err);
  if(!next){$('actMsg').textContent=err||(act&&act.kind==='amount'?'Charges before the start date keep the old amount.':'');return}
  const y=+on.slice(0,4),C=yearCharges(next,y);
  $('actMsg').innerHTML=act.kind==='amount'?`Charges before ${nice(on)} keep the old amount. ${y} total: <b>${money(C.sum)}</b>.`
    :`${C.last?`Last charge: <b>${nice(fd(C.last))}</b>, ${money(amt(next,C.last))}.`:`No charges in ${y}.`} It stays in your ${y} expenses at <b>${money(C.sum)}</b>, and nothing is planned after ${nice(on)}. A charge due on the cancel date still counts.`}
const putItem=n=>{state.items=state.items.map(x=>x.id===n.id?n:x);if(editing===n.id)resetForm()};
$('actDate').oninput=previewAct;$('actAmt').oninput=previewAct;$('actClose').onclick=closeAct;
$('actForm').onsubmit=e=>{e.preventDefault();const{next}=tryAct();if(!next){previewAct();return}putItem(next);act=null;save()};
window.dropPrice=from=>{const i=actItem();if(i){putItem(withSteps(i,priceSteps(i).filter(s=>s.from!==from)));save()}};
window.undoCancel=id=>{const i=state.items.find(x=>x.id===id);if(i&&confirm(`Undo canceling "${i.name}"? It will count as an ongoing expense again, including any charges since ${nice(i.canceled)}.`)){putItem(uncancelItem(i));save()}};

// ---- expenses by calendar year ----
let yearSel=null;
function renderYear(){const t=todayD(),now=t.getFullYear(),E=allItems().filter(i=>i.type==='expense'&&i.date);
  const first=Math.min(now,...E.map(i=>pd(i.date).getFullYear())),ys=[];for(let y=now+1;y>=Math.max(first,now-30);y--)ys.push(y);
  if(!ys.includes(yearSel))yearSel=now;const y=yearSel,cur=y===now;
  $('yrSel').innerHTML=ys.map(v=>`<option ${v===y?'selected':''}>${v}</option>`).join('');
  const row=i=>({i,all:yearCharges(i,y),sofar:cur?yearCharges(i,y,t):null});
  const R=E.filter(i=>i.freq!=='once'&&activeIn(i,y)).map(row).sort((a,b)=>b.all.sum-a.all.sum||a.i.name.localeCompare(b.i.name)),O=E.filter(i=>i.freq==='once').map(row).filter(r=>r.all.n);
  const add=(L,k)=>r2(L.reduce((s,r)=>s+r[k].sum,0)),cnt=L=>L.reduce((s,r)=>s+r.all.n,0),num=v=>`<td class="num">${v}</td>`;
  $('yrHead').innerHTML=`<th>Expense</th><th>Status</th><th class="num">Charges</th>${cur?'<th class="num">So far</th>':''}<th class="num">${y} total</th>`;
  $('yrBody').innerHTML=R.map(r=>`<tr><td>${esc(r.i.name)}<div class="sub2">${esc([r.i.category,FREQ[r.i.freq]].filter(Boolean).join(' · '))}</div></td><td>${statusPill(r.i)||(pd(r.i.date)>new Date(y,0,1)?`<span class="sub2">from ${nice(r.i.date)}</span>`:'<span class="sub2">all year</span>')}</td>${num(r.all.n)}${cur?num(money(r.sofar.sum)):''}${num(money(r.all.sum))}</tr>`).join('')
    +(O.length?`<tr><td>One-time expenses</td><td></td>${num(cnt(O))}${cur?num(money(add(O,'sofar'))):''}${num(money(add(O,'all')))}</tr>`:'')
    +(R.length||O.length?`<tr class="total"><th>Total</th><th></th><th class="num">${cnt(R)+cnt(O)}</th>${cur?`<th class="num">${money(r2(add(R,'sofar')+add(O,'sofar')))}</th>`:''}<th class="num">${money(r2(add(R,'all')+add(O,'all')))}</th></tr>`:`<tr><td class="muted" colspan="5">No expenses in ${y}.</td></tr>`);
  $('yrHint').textContent='Counts the charges that fall in the year, from each item’s start date, at the price on that date.'+(R.some(r=>r.i.asset||r.i.invest)&&y<=now?' Linked loan, HOA and investment payments only count from their next payment, so earlier ones are not in this total.':'')}
$('yrSel').onchange=()=>{yearSel=+$('yrSel').value;renderYear()};
EXTRA_RENDER.push(renderAct,renderYear);
