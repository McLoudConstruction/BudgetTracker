// ---------- What-if scenarios: test changes side by side without touching the real plan ----------
// state.scenarios = [{id,name,show,changes:[...]}], each change one of
//   {id,kind:'add', type income|expense, name, amount, freq, date, end}     a new income or bill (a raise, a car payment, new rent)
//   {id,kind:'stop', item, from}                                          an existing item stops from a date (old rent after a move)
//   {id,kind:'change', item, amount, from}                                an existing item's amount changes from a date (a raise on a paycheck)
// Scenarios only change a copy of the item list used for the comparison; Recurring expenses, the Dashboard and the Projection stay as they are.
PAGES.push('whatif');
const WI_COLORS=['#2563eb','#d97706','#7c3aed','#c53030','#0891b2'];
let wiSel=null;
const dayBefore=s=>{const d=pd(s);d.setDate(d.getDate()-1);return fd(d)};
function scenarioItems(sc){const items=allItems().map(i=>({...i}));
  sc.changes.forEach(c=>{if(c.kind==='add'){items.push({id:'wi:'+c.id,type:c.type,name:c.name,amount:+c.amount||0,category:'What-if',who:'both',freq:c.freq,date:c.date||fd(todayD()),end:c.end||''});return}
    const i=items.find(x=>x.id===c.item);if(!i)return;const from=c.from||fd(todayD()),oldEnd=i.end;
    if(!i.end||i.end>=from)i.end=dayBefore(from);
    if(c.kind==='change'&&(!oldEnd||oldEnd>=from))items.push({...i,id:i.id+'~'+c.id,end:oldEnd,amount:+c.amount||0,monthly:null,was:null,lastDate:null,pmiEnd:'',after:from})});
  return items}
const itemLabel=id=>{const i=allItems().find(x=>x.id===id);return i?i.name:'(item no longer exists)'};
function describe(c){const amt=v=>money(+v||0);
  if(c.kind==='add')return `${c.type==='income'?'Add income':'Add expense'} <b>${esc(c.name)}</b> ${amt(c.amount)} ${FREQ[c.freq].toLowerCase()}, ${c.freq==='once'?'on':'from'} ${nice(c.date)}${c.end&&c.freq!=='once'?' to '+nice(c.end):''}`;
  if(c.kind==='stop')return `Stop <b>${esc(itemLabel(c.item))}</b> from ${nice(c.from)}`;
  return `Change <b>${esc(itemLabel(c.item))}</b> to ${amt(c.amount)} from ${nice(c.from)}`}
function renderWhatIf(){if(!pageOpen('whatif'))return;const S=state.scenarios;
  if(!S.find(s=>s.id===wiSel))wiSel=S[0]?S[0].id:null;const sc=S.find(s=>s.id===wiSel);
  $('wiScen').innerHTML=S.map((s,k)=>`<tr class="${s.id===wiSel?'sel':''}"><td><span class="swatch" style="background:${WI_COLORS[k%WI_COLORS.length]}"></span><b>${esc(s.name)}</b><div class="sub2">${s.changes.length} change${s.changes.length===1?'':'s'}</div></td>
    <td><label class="inl"><input type="checkbox" ${s.show!==false?'checked':''} onchange="wiShow('${s.id}',this.checked)" style="width:auto"> Compare</label></td>
    <td><button class="link" onclick="wiPick('${s.id}')">${s.id===wiSel?'Editing':'Edit'}</button><button class="link" onclick="wiRename('${s.id}')">Rename</button><button class="link" onclick="wiCopy('${s.id}')">Copy</button><button class="link" onclick="wiDel('${s.id}')">Delete</button></td></tr>`).join('')||'<tr><td class="muted">No scenarios yet. Name one above, like "New car" or "Move to a bigger place".</td></tr>';
  $('wiEdit').hidden=!sc;
  if(sc){$('wiEditTitle').textContent='Changes in “'+sc.name+'”';
    $('wiChanges').innerHTML=sc.changes.map(c=>`<tr><td>${describe(c)}</td><td><button class="link" onclick="wiDelChange('${c.id}')">Remove</button></td></tr>`).join('')||'<tr><td class="muted">No changes yet. Add one below.</td></tr>';
    const cur=$('wiItem').value;$('wiItem').innerHTML=allItems().filter(i=>!i.end||pd(i.end)>=todayD()).sort((a,b)=>a.type.localeCompare(b.type)||a.name.localeCompare(b.name))
      .map(i=>`<option value="${esc(i.id)}">${i.type==='income'?'Income':'Expense'}: ${esc(i.name)} (${money(+rateOn(i,todayD()).amount)} ${FREQ[i.freq].toLowerCase()})</option>`).join('');if(cur)$('wiItem').value=cur;wiSync()}
  // comparison
  const H=+$('wiH').value,start=spendable(),base=projectMonths(allItems(),start,H,true),shown=S.map((s,k)=>({s,k})).filter(({s})=>s.show!==false);
  const runs=shown.map(({s,k})=>({s,color:WI_COLORS[k%WI_COLORS.length],P:projectMonths(scenarioItems(s),start,H,true)}));
  const end=P=>P[P.length-1].bal,low=P=>P.reduce((m,r)=>r.bal<m.bal?r:m,P[0]);
  $('wiTiles').innerHTML=tile('Current plan',money(end(base)),end(base)>=0?'':'exp',`after ${H} months · lowest ${money0(low(base).bal)}`)
    +runs.map(r=>{const d=end(r.P)-end(base);return tile(esc(r.s.name),money(end(r.P)),end(r.P)>=0?'':'exp',`<span class="${d>=0?'inc':'exp'}">${d>=0?'+':'-'}${money0(Math.abs(d)).replace('-','')}</span> vs plan · ${d>=0?'+':'-'}${money0(Math.abs(d/H)).replace('-','')}/mo · lowest ${money0(low(r.P).bal)}`)}).join('');
  const neg=runs.filter(r=>r.P.some(x=>x.bal<0)).map(r=>`“${esc(r.s.name)}” drops below zero in ${ml(r.P.find(x=>x.bal<0).a)}`);
  $('wiWarn').hidden=!neg.length;$('wiWarn').innerHTML=neg.join('. ')+(neg.length?'.':'');
  const ink=getComputedStyle(document.documentElement).getPropertyValue('--ink').trim();
  $('wiChart').innerHTML=lineChart({labels:base.map((r,k)=>r.a.toLocaleDateString(undefined,{month:'short'})+(r.a.getMonth()===0||k===0?" '"+String(r.a.getFullYear()).slice(2):'')),
    series:[{name:'Current plan',color:ink,vals:base.map(r=>r.bal),width:3},...runs.map(r=>({name:r.s.name,color:r.color,vals:r.P.map(x=>x.bal),dash:'7 4'}))],aria:'Running balance: current plan vs scenarios'});
  $('wiHead').innerHTML=`<th>Month</th><th class="num">Current plan</th>${runs.map(r=>`<th class="num"><span class="swatch" style="background:${r.color}"></span>${esc(r.s.name)}</th>`).join('')}`;
  $('wiTable').innerHTML=base.map((b,m)=>`<tr><td>${ml(b.a)}</td><td class="num ${b.bal<0?'exp':''}">${money0(b.bal)}<div class="sub2">net ${money0(b.net)}</div></td>${runs.map(r=>{const x=r.P[m],d=x.bal-b.bal;
    return `<td class="num ${x.bal<0?'exp':''}">${money0(x.bal)}<div class="sub2 ${Math.abs(d)<1?'':d>0?'inc':'exp'}">${Math.abs(d)<1?'same':(d>0?'+':'-')+money0(Math.abs(d)).replace('-','')}</div></td>`}).join('')}</tr>`).join('');
  $('wiLede').innerHTML=!S.length?'Try out a change before you commit to it: a raise, a new car payment, a move. Each scenario is compared with your current plan side by side, and nothing here changes your real budget.'
    :runs.length?runs.map(r=>{const d=end(r.P)-end(base);if(Math.abs(d)<1)return `<b>${esc(r.s.name)}</b> ends up about even with your current plan after ${H} months (${money0(end(r.P))}), though months in between differ.`;return `With <b>${esc(r.s.name)}</b> you would have <b class="${d>=0?'inc':'exp'}">${money0(Math.abs(d))} ${d>=0?'more':'less'}</b> after ${H} months than your current plan (${money0(end(r.P))} vs ${money0(end(base))}).`}).join(' ')+' Your real budget is unchanged.'
    :'Tick Compare on a scenario to see it next to your current plan.'}
function wiSync(){const k=$('wiKind').value,add=k==='income'||k==='expense';
  document.querySelectorAll('#wiForm [data-k]').forEach(el=>el.hidden=!el.dataset.k.split(' ').includes(add?'add':k));
  $('wiEndWrap').hidden=!add||$('wiFreq').value==='once';$('wiFromLbl').firstChild.textContent=k==='stop'?'Stops from':'New amount from';
  if(k==='change'&&!$('wiAmt').value){const i=allItems().find(x=>x.id===$('wiItem').value);if(i)$('wiAmt').placeholder=rateOn(i,todayD()).amount}}
$('wiKind').onchange=wiSync;$('wiFreq').onchange=wiSync;$('wiItem').onchange=wiSync;$('wiH').onchange=renderWhatIf;
$('wiNew').onsubmit=e=>{e.preventDefault();const n=$('wiName').value.trim();if(!n)return;const s={id:newId('w'),name:n,show:true,changes:[]};state.scenarios.push(s);wiSel=s.id;$('wiName').value='';save()};
$('wiForm').onsubmit=e=>{e.preventDefault();const sc=state.scenarios.find(s=>s.id===wiSel);if(!sc)return;const k=$('wiKind').value,id=newId('c');let c;
  if(k==='income'||k==='expense'){if(!$('wiCName').value.trim()||$('wiAmtAdd').value==='')return;c={id,kind:'add',type:k,name:$('wiCName').value.trim(),amount:r2(+$('wiAmtAdd').value),freq:$('wiFreq').value,date:$('wiDate').value||fd(todayD()),end:$('wiFreq').value==='once'?'':$('wiEnd').value}}
  else{if(!$('wiItem').value)return;c={id,kind:k,item:$('wiItem').value,from:$('wiFrom').value||fd(todayD())};if(k==='change'){if($('wiAmt').value==='')return;c.amount=r2(+$('wiAmt').value)}}
  sc.changes.push(c);['wiCName','wiAmtAdd','wiAmt','wiEnd'].forEach(f=>$(f).value='');save()};
window.wiPick=id=>{wiSel=id;renderWhatIf()};
window.wiShow=(id,on)=>{state.scenarios=state.scenarios.map(s=>s.id===id?{...s,show:on}:s);save()};
window.wiRename=id=>{const s=state.scenarios.find(x=>x.id===id),n=prompt('Scenario name',s.name);if(n&&n.trim()){state.scenarios=state.scenarios.map(x=>x.id===id?{...x,name:n.trim().slice(0,40)}:x);save()}};
window.wiCopy=id=>{const s=state.scenarios.find(x=>x.id===id),c={...clone(s),id:newId('w'),name:(s.name+' (copy)').slice(0,40)};c.changes=c.changes.map(x=>({...x,id:newId('c')}));state.scenarios.push(c);wiSel=c.id;save()};
window.wiDel=id=>{const s=state.scenarios.find(x=>x.id===id);if(confirm(`Delete the scenario "${s.name}"?`)){state.scenarios=state.scenarios.filter(x=>x.id!==id);save()}};
window.wiDelChange=cid=>{state.scenarios=state.scenarios.map(s=>s.id===wiSel?{...s,changes:s.changes.filter(c=>c.id!==cid)}:s);save()};
$('wiDate').value=fd(new Date());$('wiFrom').value=fd(new Date());
EXTRA_RENDER.push(renderWhatIf);window.addEventListener('hashchange',()=>{if(location.hash==='#whatif')renderWhatIf()});
