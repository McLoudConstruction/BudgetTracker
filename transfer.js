// ---------- Balance transfer cards and intro APR tracking ----------
// Adding a transfer card moves `amount` off the source card and creates a new card owing amount + fee.
// The new card keeps transfer{from,fromName,amount,fee,feePct (null for a flat fee),date}; its intro rate uses the
// same promoApr / promoEnd fields as every other card, which allDebts() hands to the payoff engine (debt.js).
const btNum=id=>{const v=parseFloat($(id).value);return isFinite(v)?v:null};
const btSource=()=>state.cards.find(c=>c.id===$('btFrom').value);
function btCalc(){const src=btSource(),amt=btNum('btAmt');if(!src||!(amt>0))return null;
  const t=DebtPlan.transfer(amt,$('btFeeType').value,btNum('btFee')),months=Math.floor(btNum('btMonths')||0),date=$('btDate').value||fd(todayD());
  const hasIntro=btNum('btIntro')!=null&&months>0;
  return{src,...t,date,left:r2((+src.balance||0)-t.amount),over:t.amount>r2(+src.balance||0),months,hasIntro,promoEnd:hasIntro?fd(addMonths(pd(date),months)):''}}
// Total cost with and without the transfer, paying the same amount a month either way
function btCompare(T,card){const debts=allDebts(),m=curMethod(),before=DebtPlan.plan(debts,+state.debtExtra||0,m),intro=cardIntro(card);
  const moved=debts.map(d=>d.id===T.src.id?{...d,balance:T.left}:d).filter(d=>d.balance>0)
    .concat({id:'__bt',name:card.name,balance:T.balance,apr:+card.apr||0,min:+card.min||0,limit:+card.limit||0,promoApr:intro?intro.apr:null,promoMonths:intro?intro.months:0,rank:1e6});
  const mins=moved.reduce((s,d)=>s+d.min,0);if(mins>before.budget+.005)return null;
  const after=DebtPlan.plan(moved,r2(before.budget-mins),m);
  return before.finished&&after.finished?{saved:r2(before.totalInterest-after.totalInterest-T.fee),budget:before.budget}:null}
function btCard(T){const opt=id=>{const v=btNum(id);return v==null?'':r2(v)},day=id=>{const v=btNum(id);return v==null?'':Math.min(31,Math.max(1,Math.floor(v)))};
  return{id:newId('c'),name:$('btName').value.trim(),last4:$('btLast4').value.replace(/\D/g,'').slice(-4),balance:T.balance,limit:opt('btLimit'),apr:opt('btApr'),min:opt('btMin'),
    dueDay:day('btDue'),statementDay:day('btStmt'),promoApr:T.hasIntro?opt('btIntro'):'',promoEnd:T.promoEnd,note:'',
    transfer:{from:T.src.id,fromName:T.src.name+(T.src.last4?' ••'+T.src.last4:''),amount:T.amount,fee:T.fee,feePct:$('btFeeType').value==='pct'?btNum('btFee')||0:null,date:T.date}}}
function btPreview(){const T=btCalc(),out=$('btPreview');
  $('btAmt').setCustomValidity(T&&T.over?`That card only owes ${money(+T.src.balance)}.`:'');
  $('btMonths').setCustomValidity((btNum('btIntro')==null)===!(btNum('btMonths')>0)?'':'Fill in both the intro APR and its months, or leave both empty.');
  out.hidden=!T;if(!T)return;
  if(T.over){out.innerHTML=`<b>${esc(T.src.name)}</b> only owes ${money(+T.src.balance)}. Lower the amount to transfer.`;return}
  const lim=btNum('btLimit'),card=btCard(T),intro=cardIntro(card),ready=btNum('btApr')!=null&&btNum('btMin')!=null,cmp=ready?btCompare(T,card):null;
  out.innerHTML=`New card starts at <b>${money(T.balance)}</b> (${money(T.amount)} + ${money(T.fee)} fee). <b>${esc(T.src.name)}</b> goes from ${money(+T.src.balance)} to <b>${money(T.left)}</b>.`
    +(intro&&intro.months?`<br>To clear it before the intro rate ends on ${nice(intro.end)}, pay about <b>${money(DebtPlan.clearIn(T.balance,intro.apr,intro.months))}</b> a month.`:'')
    +(cmp?`<br>Paying the same ${money(cmp.budget)} a month on all your debts, the transfer <b class="${cmp.saved>=0?'inc':'exp'}">${cmp.saved>=0?'saves':'costs'} about ${money(Math.abs(cmp.saved))}</b>${cmp.saved>=0?' after the fee':' more, counting the fee'}.`:'')
    +(lim&&T.balance>lim?`<br><b class="exp">This is over the new card's ${money(lim)} limit.</b> Card companies usually count the fee toward the limit.`:'')}
function btReset(){$('btForm').reset();$('btDate').value=fd(todayD());$('btPreview').hidden=true}
function btOpen(on){$('btSec').hidden=!on;$('btOpen').hidden=on;if(on){btReset();setTimeout(()=>$('btSec').scrollIntoView({behavior:'smooth'}),60)}}
function renderTransfer(){const L=state.cards.filter(c=>+c.balance>0),cur=$('btFrom').value;
  $('btFrom').innerHTML='<option value="">Choose a card…</option>'+L.map(c=>`<option value="${c.id}">${esc(c.name)}${c.last4?' ••'+esc(c.last4):''} (${money(+c.balance)} at ${cardRate(c)}%)</option>`).join('');
  $('btFrom').value=L.some(c=>c.id===cur)?cur:'';$('btNone').hidden=L.length>0;$('btForm').hidden=!L.length;if(!$('btSec').hidden)btPreview()}
EXTRA_RENDER.push(renderTransfer);
$('btOpen').onclick=()=>btOpen(true);$('btCancel').onclick=()=>btOpen(false);
$('btAll').onclick=()=>{const s=btSource();if(s){$('btAmt').value=+s.balance;btPreview()}else $('btFrom').focus()};
$('btForm').oninput=btPreview;$('btForm').onchange=btPreview;
$('btForm').onsubmit=e=>{e.preventDefault();const T=btCalc();if(!T||T.over)return;const card=btCard(T);
  if(editingCard===T.src.id)resetCardForm();  // that form still holds the old balance
  state.cards=state.cards.map(c=>c.id===T.src.id?{...c,balance:T.left}:c).concat(card);btOpen(false);save();
  $('btMsg').hidden=false;$('btMsg').innerHTML=`Added <b>${esc(card.name)}</b> with ${money(card.balance)}. ${esc(T.src.name)} now owes ${money(T.left)}. Both are in your <a href="#debts">Debt paydown</a> plan.`+(T.left>0?` If ${esc(T.src.name)}'s minimum payment drops, update it with Edit.`:'')};

// Debt paydown: where each intro rate stands and what will be left when it ends on the chosen plan
function renderIntro(debts,cur){const L=debts.filter(d=>d.promoApr!=null).sort((a,b)=>a.promoEnd.localeCompare(b.promoEnd));$('dIntroCard').hidden=!L.length;
  $('dIntro').innerHTML=L.map(d=>{const c=state.cards.find(x=>x.id===d.id)||{},n=d.promoMonths,done=cur.paidOff[d.id],r=n?cur.months[n-1]:null,left=!n?d.balance:done&&done<=n?0:r&&r.rows[d.id]?r.rows[d.id].balance:null,
      need=n?DebtPlan.clearIn(d.balance,d.promoApr,n):null;
    return `<tr><td><b>${esc(d.name)}</b>${c.transfer?`<div class="sub2" style="white-space:normal;max-width:240px">${transferText(c.transfer)}</div>`:''}</td><td class="num">${d.promoApr.toFixed(2)}%<div class="sub2">then ${d.apr.toFixed(2)}%</div></td>
      <td>${nice(d.promoEnd)}<div class="sub2">${n?`${n} month${n===1?'':'s'} left`:'ends this month'}</div></td><td class="num">${money(d.balance)}</td><td class="num">${need==null?'—':money(need)+'<div class="sub2">a month</div>'}</td>
      <td class="num">${left==null?'—':left<=0?`<span class="inc">$0.00</span><div class="sub2">paid off ${mName(done)}</div>`:`<span class="exp">${money(left)}</span><div class="sub2">then ${money(left*d.apr/1200)} a month interest</div>`}</td></tr>`}).join('')}
