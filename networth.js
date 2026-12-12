// ---------- Net worth: what you own minus what you owe, with a snapshot each month ----------
// state.nwSnaps = [{id:'nw<YYYY-MM>', month:'YYYY-MM', own, owe, net, manual?}]
// The current month's snapshot is refreshed on every save (snapNetWorth, called from save() in app.js) and freezes when the month ends.
// Past months can be typed in by hand to fill in history.
PAGES.push('networth');
function netWorthNow(){const t=todayD(),own=[],owe=[];
  state.accounts.forEach(a=>own.push({name:a.name,kind:a.protect?'Savings':'Checking',val:+a.balance||0,href:'#accounts'}));
  (state.invest||[]).forEach(v=>own.push({name:v.name,kind:(typeof INV_TYPES!=='undefined'&&INV_TYPES[v.type])||'Investment',val:+v.balance||0,href:'#retire'}));
  state.assets.forEach(a=>{if(+a.value)own.push({name:a.name,kind:AKIND[a.kind]||'Property',val:+a.value,href:'#assets'})});
  state.cards.forEach(c=>{if(+c.balance)owe.push({name:c.name+(c.last4?' ••'+c.last4:''),kind:'Credit card',val:+c.balance,href:'#cards'})});
  state.debts.forEach(d=>{if(+d.balance)owe.push({name:d.name,kind:'Loan / other',val:+d.balance,href:'#debts'})});
  state.assets.forEach(a=>{const S=assetStatus(a);if(S&&!S.err&&!S.paidOff&&S.bal)owe.push({name:a.name+' '+loanWord(a),kind:a.kind==='home'?'Mortgage':'Loan',val:S.bal,href:'#assets'})});
  const sum=L=>r2(L.reduce((s,x)=>s+x.val,0)),o=sum(own),w=sum(owe);return{own,owe,ownTot:o,oweTot:w,net:r2(o-w)}}
const monthKey=d=>fd(d).slice(0,7);
const keyLabel=(k,long)=>{const[y,m]=k.split('-').map(Number);return new Date(y,m-1,1).toLocaleDateString(undefined,{month:long?'long':'short',year:'numeric'})};
// returns true when it changed something
function snapNetWorth(){const N=netWorthNow();if(!N.own.length&&!N.owe.length)return false;const k=monthKey(todayD()),id='nw'+k;
  const s={id,month:k,own:N.ownTot,owe:N.oweTot,net:N.net},cur=state.nwSnaps.find(x=>x.id===id);
  if(cur&&cur.own===s.own&&cur.owe===s.owe&&!cur.manual)return false;
  state.nwSnaps=state.nwSnaps.filter(x=>x.id!==id).concat([s]).sort((a,b)=>a.month.localeCompare(b.month));return true}
function renderNetWorth(){const N=netWorthNow(),S=state.nwSnaps.slice().sort((a,b)=>a.month.localeCompare(b.month)),k=monthKey(todayD());
  const prev=S.filter(x=>x.month<k).pop(),first=S[0],chg=prev?r2(N.net-prev.net):null;
  $('nwTiles').innerHTML=tile('Net worth',money(N.net),N.net>=0?'inc':'exp','own minus owe')+tile('What you own',money(N.ownTot),'',`${N.own.length} account${N.own.length===1?'':'s'} and things`)
    +tile('What you owe',money(N.oweTot),N.oweTot?'exp':'',`${N.owe.length} debt${N.owe.length===1?'':'s'}`)+tile('Change since last month',chg==null?'—':(chg>=0?'+':'')+money(chg),chg==null?'':chg>=0?'inc':'exp',prev?'vs '+keyLabel(prev.month):'first month recorded');
  $('nwLede').innerHTML=!N.own.length&&!N.owe.length?'Add your <a href="#accounts">accounts</a>, <a href="#assets">home and vehicles</a> and debts, and your net worth appears here.'
    :`Your net worth is <b>${money(N.net)}</b>: <b>${money(N.ownTot)}</b> in what you own minus <b>${money(N.oweTot)}</b> you owe.`+(first&&first.month<k?` Since ${keyLabel(first.month,true)} it has ${N.net>=first.net?'grown':'dropped'} by <b>${money(Math.abs(N.net-first.net))}</b>.`:' A snapshot is saved each month, so the chart fills in as time goes by.');
  const list=(L,cls)=>L.sort((a,b)=>b.val-a.val).map(x=>`<tr><td><a href="${x.href}">${esc(x.name)}</a><div class="sub2">${esc(x.kind)}</div></td><td class="num ${cls}">${money(x.val)}</td></tr>`).join('');
  $('nwOwn').innerHTML=(list(N.own,'')||'<tr><td class="muted">Nothing added yet.</td></tr>')+(N.own.length?`<tr class="total"><th>Total</th><th class="num">${money(N.ownTot)}</th></tr>`:'');
  $('nwOwe').innerHTML=(list(N.owe,'exp')||'<tr><td class="muted">No debts. Nice.</td></tr>')+(N.owe.length?`<tr class="total"><th>Total</th><th class="num">${money(N.oweTot)}</th></tr>`:'');
  const cs=getComputedStyle(document.documentElement);
  $('nwChart').innerHTML=S.length>=2?lineChart({labels:S.map(x=>keyLabel(x.month)),bars:[{name:'Own',color:cs.getPropertyValue('--mint-2').trim(),vals:S.map(x=>x.own)},{name:'Owe',color:cs.getPropertyValue('--exp').trim(),vals:S.map(x=>-x.owe)}],
    series:[{name:'Net worth',color:cs.getPropertyValue('--ink').trim(),vals:S.map(x=>x.net)}],aria:'Net worth by month'}):'<p class="muted">The chart starts once there are two months. Add earlier months below if you know them.</p>';
  $('nwHist').innerHTML=S.slice().reverse().map((x,i,a)=>{const before=a[i+1],d=before?r2(x.net-before.net):null;
    return `<tr><td>${keyLabel(x.month,true)}${x.month===k?' <span class="pill">this month, updates as you go</span>':x.manual?' <span class="pill">typed in</span>':''}</td><td class="num">${money(x.own)}</td><td class="num exp">${money(x.owe)}</td><td class="num ${x.net>=0?'':'exp'}"><b>${money(x.net)}</b></td><td class="num ${d==null?'':d>=0?'inc':'exp'}">${d==null?'—':(d>=0?'+':'')+money(d)}</td><td>${x.month!==k?`<button class="link" onclick="delSnap('${x.id}')">Delete</button>`:''}</td></tr>`}).join('')||'<tr><td class="muted">No snapshots yet.</td></tr>'}
window.delSnap=id=>{const x=state.nwSnaps.find(s=>s.id===id);if(x&&confirm(`Delete the ${keyLabel(x.month,true)} snapshot?`)){state.nwSnaps=state.nwSnaps.filter(s=>s.id!==id);save()}};
$('nwForm').onsubmit=e=>{e.preventDefault();const m=$('nwMonth').value;if(!m)return;if(m>=monthKey(todayD())){$('nwErr').textContent='This month is recorded for you. Pick an earlier month.';return}
  const own=r2(+$('nwOwnIn').value||0),owe=r2(+$('nwOweIn').value||0);$('nwErr').textContent='';
  state.nwSnaps=state.nwSnaps.filter(s=>s.id!=='nw'+m).concat([{id:'nw'+m,month:m,own,owe,net:r2(own-owe),manual:true}]).sort((a,b)=>a.month.localeCompare(b.month));$('nwForm').reset();save()};
DASH_TILES.push(()=>{const N=netWorthNow();return N.own.length||N.owe.length?tile('Net worth',money(N.net),N.net>=0?'inc':'exp','<a href="#networth">own minus owe</a>'):''});
EXTRA_RENDER.push(renderNetWorth);
