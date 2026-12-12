// ---------- Payday balance check: type your real balance, see if you are ahead of or behind the plan ----------
// state.checks = [{id, on:'YYYY-MM-DD', bal (what the bank shows), proj (what the plan expected that day)}]
// The plan's figure starts from the last check (or, for the first one, from your spendable accounts as entered)
// and adds every income and bill scheduled since then up to and including the check date. No itemizing needed.
function lastPlanBase(before){const prev=state.checks.filter(c=>c.on<before).sort((a,b)=>a.on.localeCompare(b.on)).pop();
  if(prev)return{bal:+prev.bal,on:prev.on,from:'your last check'};
  const sp=state.accounts.filter(a=>!a.protect),d=sp.map(a=>a.asOf).filter(Boolean).sort()[0]||fd(todayD());
  return{bal:spendable(),on:d,from:'your account balances'}}
function plannedOn(on){const B=lastPlanBase(on),a=pd(B.on),b=pd(on);a.setDate(a.getDate()+1);let v=B.bal;
  if(a<=b)allItems().forEach(i=>occ(i,a,b).forEach(d=>v+=signedOn(i,d)));return{proj:r2(v),base:B}}
function nextPayday(){const t=todayD(),to=new Date(t.getFullYear(),t.getMonth()+2,0);let n=null;
  allItems().filter(i=>i.type==='income'&&i.freq!=='once').forEach(i=>occ(i,t,to).slice(0,1).forEach(d=>{if(!n||d<n)n=d}));return n}
function renderPayday(){const one=state.accounts.filter(a=>!a.protect);$('pcUpdWrap').hidden=one.length!==1;
  if(one.length===1)$('pcUpdName').textContent=one[0].name;
  const nd=nextPayday(),t=todayD();
  $('pcNext').innerHTML=nd?(nd.getTime()===t.getTime()?'Today is payday.':`Next payday: <b>${nd.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'})}</b>.`):'';
  previewPayday();
  const C=state.checks.slice().sort((a,b)=>b.on.localeCompare(a.on));
  $('pcList').innerHTML=C.map(c=>{const d=r2(c.bal-c.proj);return `<tr><td>${nice(c.on)}</td><td class="num">${money(c.proj)}</td><td class="num"><b>${money(c.bal)}</b></td>
    <td class="num ${Math.abs(d)<1?'':d>0?'inc':'exp'}">${Math.abs(d)<1?'on plan':(d>0?'+':'')+money(d)}<div class="sub2">${Math.abs(d)<1?'':d>0?'ahead':'behind'}</div></td><td><button class="link" onclick="delCheck('${c.id}')">Delete</button></td></tr>`}).join('');
  $('pcHist').hidden=!C.length;
  if(C.length>1){const tot=r2(C.reduce((s,c)=>s+(c.bal-c.proj),0));$('pcSum').innerHTML=`Over ${C.length} checks you have come out <b class="${tot>=0?'inc':'exp'}">${money(Math.abs(tot))} ${tot>=0?'ahead of':'behind'}</b> the plan in total, about ${money(Math.abs(tot/C.length))} a check.`}else $('pcSum').textContent=''}
function previewPayday(){const on=$('pcDate').value,v=$('pcBal').value;if(!on||v===''){$('pcPreview').textContent='';return}
  const P=plannedOn(on);let h=`The plan expects about <b>${money(P.proj)}</b> on ${nice(on)} (starting from ${P.base.from} on ${nice(P.base.on)}).`;
  if(v!==''){const d=r2(+v-P.proj);h+=Math.abs(d)<1?' You are right on plan.':` You are <b class="${d>0?'inc':'exp'}">${money(Math.abs(d))} ${d>0?'ahead':'behind'}</b>.`}
  $('pcPreview').innerHTML=h}
$('pcDate').oninput=previewPayday;$('pcBal').oninput=previewPayday;
$('pcForm').onsubmit=e=>{e.preventDefault();const on=$('pcDate').value,bal=r2(parseFloat($('pcBal').value));if(!on||isNaN(bal))return;
  const{proj}=plannedOn(on);state.checks=state.checks.filter(c=>c.on!==on).concat([{id:newId('k'),on,bal,proj}]);
  const one=state.accounts.filter(a=>!a.protect);
  if(one.length===1&&$('pcUpd').checked&&on===fd(todayD())){state.accounts=state.accounts.map(a=>a.id===one[0].id?{...a,balance:bal,asOf:on}:a)}
  $('pcBal').value='';save()};
window.delCheck=id=>{if(confirm('Delete this balance check?')){state.checks=state.checks.filter(c=>c.id!==id);save()}};
DASH_TILES.push(()=>{const c=state.checks.slice().sort((a,b)=>b.on.localeCompare(a.on))[0];if(!c)return '';const d=r2(c.bal-c.proj);
  return tile('Last payday check',Math.abs(d)<1?'On plan':(d>0?'+':'-')+money(Math.abs(d)).replace('-',''),Math.abs(d)<1?'':d>0?'inc':'exp',`<a href="#accounts">${d>0?'ahead':d<0?'behind':''} · ${pd(c.on).toLocaleDateString(undefined,{month:'short',day:'numeric'})}</a>`)});
EXTRA_RENDER.push(renderPayday);
$('pcDate').value=fd(new Date());
