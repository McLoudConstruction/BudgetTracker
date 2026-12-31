// Budget Tracker app. Data lives in one private row per user in Supabase (owner-only row-level security).
// Data shape: {accounts[], startBal (kept = spendable total, for older copies), items[], cards[], debts[], assets[], debtExtra, debtMethod, debtOrder[], consol{},
//   paid[] (bills ticked off, bills.js), checks[] (payday balance checks, payday.js), nwSnaps[] (monthly net worth, networth.js), invest[] + retire{} (invest.js), scenarios[] (what-ifs, whatif.js)}
// Home and vehicle loans (assets[]) are not copied into items[] or debts[]: they are added on the fly by allItems() and allDebts().
const $=id=>document.getElementById(id);
const FREQ={once:'One time',weekly:'Weekly',biweekly:'Every 2 weeks',semimonthly:'Twice a month',monthly:'Monthly',quarterly:'Quarterly',yearly:'Yearly'};
// Paychecks every week or every 2 weeks count as 4 or 2 a month in the budget; the 5th or 3rd in a month is shown as an extra paycheck.
const BASEMONTH={weekly:4,biweekly:2},PERYEAR={once:0,weekly:52,biweekly:26,semimonthly:24,monthly:12,quarterly:4,yearly:1};
const PERMONTH={once:0,weekly:52/12,biweekly:26/12,semimonthly:2,monthly:1,quarterly:1/3,yearly:1/12};
const SB_URL='https://eypznikqznggqsydfckn.supabase.co',SB_KEY='sb_publishable_taExmCOvcNMBZlcBMuRDDQ_GzV7BYq1';
// Read invite / password-reset links before the Supabase client consumes the URL
const URLF=(()=>{const q=new URLSearchParams(location.search),h=new URLSearchParams(location.hash.slice(1));return{welcome:q.has('welcome'),type:h.get('type'),err:h.get('error_description')||q.get('error_description')}})();
const sb=supabase.createClient(SB_URL,SB_KEY);
function blank(){return{people:[{id:'p1',name:'Person 1'},{id:'p2',name:'Person 2'}],items:[],accounts:[],salaries:[],startBal:0,cards:[],debts:[],assets:[],debtExtra:0,debtMethod:'snowball',debtOrder:[],consol:{ids:[],fee:3,introApr:0,introMonths:15,apr:22},paid:[],checks:[],nwSnaps:[],invest:[],retire:{},scenarios:[]}}
function normalize(d){const had=d&&Array.isArray(d.accounts);const s={...blank(),...(d||{})};
  // older data had one 'starting balance': it becomes a checking account the first time['items','cards','debts','assets','accounts','salaries','debtOrder','paid','checks','nwSnaps','invest','scenarios'].forEach(k=>{if(!Array.isArray(s[k]))s[k]=[]});
  if(!had&&+s.startBal)s.accounts=[{id:'acct1',name:'Checking',type:'checking',balance:+s.startBal,asOf:'',who:'both',note:'From your old starting balance',protect:false}];if(!Array.isArray(s.people)||!s.people.length)s.people=blank().people;s.consol={...blank().consol,...(s.consol||{})};if(!Array.isArray(s.consol.ids))s.consol.ids=[];if(!s.retire||typeof s.retire!=='object')s.retire={};return s}
let state=blank(),editing=null,editingCard=null,editingDebt=null,openAssetId=null;
// Savings are "do not touch": only accounts without that flag count as money you can spend
const spendable=()=>state.accounts.filter(a=>!a.protect).reduce((s,a)=>s+(+a.balance||0),0);
const protectedTotal=()=>state.accounts.filter(a=>a.protect).reduce((s,a)=>s+(+a.balance||0),0);
function save(){state.startBal=r2(spendable());if(typeof snapNetWorth==='function')snapNetWorth();render();writeCloud()}
const money=n=>(n<0?'-':'')+'$'+Math.abs(n).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2});
const money0=n=>(n<0?'-':'')+'$'+Math.abs(Math.round(n)).toLocaleString();
const pct=n=>(Math.round(n*1000)/10)+'%';
const pd=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const fd=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const nice=s=>s?pd(s).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}):'';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const r2=n=>Math.round(n*100)/100;
const todayD=()=>{const t=new Date();t.setHours(0,0,0,0);return t};
function addMonths(base,n){const d=new Date(base.getFullYear(),base.getMonth()+n,1);const last=new Date(d.getFullYear(),d.getMonth()+1,0).getDate();d.setDate(Math.min(base.getDate(),last));return d}
// All dates an item occurs on within [from,to]
function occurrences(it,from,to){
  const out=[],start=pd(it.date),end=it.end?pd(it.end):null;
  const ok=d=>d>=from&&d<=to&&(!end||d<=end);
  if(it.freq==='once'){if(ok(start))out.push(start);return out}
  if(it.freq==='semimonthly'){const day=start.getDate(),days=day<=15?[day,day+15]:[day-15,day];
    for(let i=0;;i++){const m0=new Date(start.getFullYear(),start.getMonth()+i,1);if(m0>to||(end&&m0>end))break;const last=new Date(m0.getFullYear(),m0.getMonth()+1,0).getDate();
      days.forEach(dd=>{const d=new Date(m0.getFullYear(),m0.getMonth(),Math.min(dd,last));if(d>=start&&ok(d))out.push(d)})}return out}
  if(it.freq==='weekly'||it.freq==='biweekly'){const step=it.freq==='weekly'?7:14;let d=new Date(start);
    if(d<from){const k=Math.floor((from-d)/864e5/step);d.setDate(d.getDate()+k*step)}
    for(;d<=to&&(!end||d<=end);d=new Date(d.getFullYear(),d.getMonth(),d.getDate()+step))if(ok(d))out.push(new Date(d));return out}
  const m={monthly:1,quarterly:3,yearly:12}[it.freq];
  for(let i=0;;i++){const d=addMonths(start,i*m);if(d>to||(end&&d>end))break;if(ok(d))out.push(d)}
  return out}
const signed=it=>it.type==='income'?+it.amount:-it.amount;
// An item can have earlier prices (was[], see recurring.js): rateOn gives the item at the price of that date.
const rateOn=(it,d)=>{const s=it.was&&it.was.length?fd(d):'',w=s&&it.was.find(w=>s<w.until);return w?{...it,amount:w.amount,monthly:w.monthly||null,was:null}:it};
const amt=(x,d)=>amtAt(rateOn(x,d),d);
const amtAt=(it,d)=>it.firstDate&&d.getTime()===pd(it.firstDate).getTime()?it.firstAmt:it.lastDate&&d.getTime()===pd(it.lastDate).getTime()?it.lastAmt:it.pmiEnd&&d>pd(it.pmiEnd)?r2(it.amount-it.pmi):Season.amountOn(it,d);const signedOn=(it,d)=>it.type==='income'?amt(it,d):-amt(it,d);
const CATS={expense:['Housing','Utilities','Groceries','Dining out','Transportation & fuel','Car payment','Insurance','Healthcare','Debt payments','Phone & internet','Subscriptions','Childcare & education','Pets','Entertainment','Personal care','Clothing','Home maintenance','Savings & investing','Gifts & donations','Taxes','Travel','Other'],
  income:['Paycheck','Side income','Business income','Benefits','Interest & dividends','Rental income','Gifts received','Refunds','Other income']};
const whoName=w=>w==='both'?'Both':(state.people.find(p=>p.id===w)||{}).name||'';
function catOptions(type,cur){const base=CATS[type]||CATS.expense,used=[...new Set(state.items.filter(i=>i.type===type).map(i=>i.category).filter(c=>c&&!base.includes(c)))].sort();
  if(cur&&!base.includes(cur)&&!used.includes(cur))used.push(cur);
  return '<option value="">Choose…</option>'+base.map(c=>`<option>${esc(c)}</option>`).join('')+(used.length?`<optgroup label="Your categories">${used.map(c=>`<option>${esc(c)}</option>`).join('')}</optgroup>`:'')+'<option value="__custom">Add your own…</option>'}
function setCat(v){$('fCat').innerHTML=catOptions($('fType').value,v);$('fCat').value=v||'';$('catCustomWrap').hidden=true;$('fCatCustom').value=''}
const catValue=()=>$('fCat').value==='__custom'?$('fCatCustom').value.trim():$('fCat').value;
function whoOptions(sel,withAll){sel.innerHTML=(withAll?'<option value="all">Everyone</option>':'')+state.people.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('')+'<option value="both">Both / shared</option>'+(withAll?'<option value="">Not set</option>':'')}
// Which bank account or credit card an item is paid from / deposited to: 'acct:<id>' | 'card:<id>' | '' (not set)
function acctOptions(sel,withAll){const A=state.accounts,C=state.cards,cur=sel.value;
  sel.innerHTML=(withAll?'<option value="all">All accounts &amp; cards</option>':'')+'<option value="">'+(withAll?'Not set':'Not set')+'</option>'
    +(A.length?'<optgroup label="Bank accounts">'+A.map(a=>`<option value="acct:${a.id}">${esc(a.name)}</option>`).join('')+'</optgroup>':'')
    +(C.length?'<optgroup label="Credit cards">'+C.map(c=>`<option value="card:${c.id}">${esc(c.name)}${c.last4?' ••'+esc(c.last4):''}</option>`).join('')+'</optgroup>':'');
  sel.value=withAll&&!sel.dataset.init?'all':[...sel.options].some(o=>o.value===cur)?cur:(withAll?'all':'');sel.dataset.init=1}
function acctName(v){if(!v)return '';const[k,id]=v.split(':');if(k==='acct'){const a=state.accounts.find(x=>x.id===id);return a?a.name:''}
  const c=state.cards.find(x=>x.id===id);return c?c.name+(c.last4?' ••'+c.last4:''):''}
const setAcct=(sel,v)=>{acctOptions(sel);sel.value=[...sel.options].some(o=>o.value===v)?v:''};
const baseN=it=>it.type==='income'?BASEMONTH[it.freq]:0;
// Per month and per year at today's price
const pm=x=>{const it=rateOn(x,todayD());return Season.perMonthAvg(it)??it.amount*(baseN(it)||PERMONTH[it.freq])};
const py=it=>it.freq==='monthly'?pm(it)*12:rateOn(it,todayD()).amount*PERYEAR[it.freq];
// Still repeating today (a canceled item stops counting on its cancel date), and active at any point in a calendar year
const running=i=>i.freq!=='once'&&(!i.end||(i.canceled?pd(i.end)>todayD():pd(i.end)>=todayD()));
const activeIn=(i,y)=>i.date<=y+'-12-31'&&(!i.end||i.end>=y+'-01-01');
const statusPill=i=>i.canceled?`<span class="pill late">${pd(i.canceled)>todayD()?'Cancels':'Canceled'} ${nice(i.canceled)}</span>`:i.end&&!running(i)&&i.freq!=='once'?`<span class="pill">Ended ${nice(i.end)}</span>`:'';
const tile=(l,v,c,sub)=>`<div class="tile"><div class="lbl">${l}</div><div class="val ${c||''}">${v}</div>${sub?`<div class="sub">${sub}</div>`:''}</div>`;
const monthAt=k=>{const t=new Date();return new Date(t.getFullYear(),t.getMonth()+k,1)};
const mName=k=>monthAt(k).toLocaleDateString(undefined,{month:'short',year:'numeric'});
const ml=d=>d.toLocaleDateString(undefined,{month:'short',year:'numeric'});

// ---------- no browser autofill on the app's own fields (names, amounts, notes) ----------
// autocomplete="off" for the browser's own suggestions, plus the ignore flags that password managers
// (LastPass, 1Password, Bitwarden, Dashlane) look for, and neutral name attributes so nothing guesses "person's name".
document.querySelectorAll('#appView form').forEach(f=>f.setAttribute('autocomplete','off'));
document.querySelectorAll('#appView input:not([type=password]):not([type=checkbox]):not([type=file])').forEach((el,i)=>{
  el.setAttribute('autocomplete','off');el.setAttribute('autocorrect','off');el.setAttribute('spellcheck','false');
  el.setAttribute('data-lpignore','true');el.setAttribute('data-1p-ignore','');el.setAttribute('data-bwignore','');el.setAttribute('data-form-type','other');
  if(!el.name)el.name='bt_field_'+(el.id||i)});

// ---------- pages ----------
const PAGES=['dashboard','projection','accounts','pay','recurring','cards','debts','assets','loans','data','settings'];
// Sidebar groups; a group with more than one page shows its pages as tabs across the top (#subnav).
// Each group link remembers the last page you opened in it. Old #page links still work.
const NAV_GROUPS=[{id:'dashboard',pages:['dashboard']},{id:'budget',pages:['recurring','bills','pay']},{id:'money',pages:['accounts','networth']},
  {id:'debt',pages:['cards','debts','assets','loans']},{id:'plan',pages:['projection','whatif','retire']},{id:'settings',pages:['settings','data']}];
const PAGE_LABELS={dashboard:'Dashboard',projection:'Projection',recurring:'Recurring expenses',bills:'Bills checklist',pay:'Take-home pay',accounts:'Accounts',networth:'Net worth',
  cards:'Credit cards',debts:'Debt paydown',assets:'Home &amp; vehicles',loans:'Loan calculator',whatif:'What-if scenarios',retire:'Retirement &amp; investing',settings:'Settings',data:'Import / export'};
const lastInGroup={};  // pages in their own files add themselves
function route(){const p=PAGES.includes(location.hash.slice(1))?location.hash.slice(1):'dashboard';
  document.querySelectorAll('main.page').forEach(m=>m.hidden=m.dataset.page!==p);
  const g=NAV_GROUPS.find(x=>x.pages.includes(p))||NAV_GROUPS[0];
  document.querySelectorAll('#nav a').forEach(a=>{a.classList.toggle('on',a.dataset.group===g.id);a.href='#'+(a.dataset.group===g.id?p:lastInGroup[a.dataset.group]||NAV_GROUPS.find(x=>x.id===a.dataset.group).pages[0])});
  lastInGroup[g.id]=p;
  $('subnav').hidden=g.pages.length<2;$('subnav').innerHTML=g.pages.map(x=>`<a href="#${x}" class="${x===p?'on':''}">${PAGE_LABELS[x]}</a>`).join('');
  document.body.classList.remove('navopen');window.scrollTo(0,0)}
window.addEventListener('hashchange',route);
$('menuBtn').onclick=()=>document.body.classList.toggle('navopen');$('scrim').onclick=()=>document.body.classList.remove('navopen');

// ---------- derived numbers ----------
// ---------- home & vehicle loans feed the bills list, projection and debt plan ----------
const AKIND={home:'Home',vehicle:'Vehicle',other:'Other'};
const assetStatus=a=>Assets.status(a,todayD());
const loanWord=a=>a.kind==='home'?'mortgage':'loan';
function assetItems(){const out=[];
  state.assets.forEach(a=>{if(a.showBill===false)return;const S=assetStatus(a),who=a.who||'both';
    if(S&&!S.err&&!S.paidOff)out.push({id:'asset:'+a.id,asset:a.id,type:'expense',name:a.name+(a.kind==='home'?' mortgage':' payment'),amount:S.monthly,
      category:a.kind==='home'?'Housing':a.kind==='vehicle'?'Car payment':'Debt payments',who,acct:a.acct||'',freq:'monthly',date:fd(S.next),end:fd(S.end),lastDate:fd(S.end),lastAmt:S.lastAmt,
      pmi:S.pmiMonths?S.pmi:0,pmiEnd:S.pmiMonths&&S.pmiMonths<S.months?fd(S.pmiEnd):'',note:`${S.apr}% ${loanWord(a)}, ${S.months} payments left`+(S.escrowMo||S.pmiMonths?', with '+[S.escrowMo?'escrow':'',S.pmiMonths?'PMI':''].filter(Boolean).join(' + '):'')});
    if(a.kind==='home'&&+a.hoa>0){const n=S&&!S.err&&!S.paidOff?S.next:monthAt(1);out.push({id:'asset-hoa:'+a.id,asset:a.id,type:'expense',name:a.name+' HOA',amount:r2(+a.hoa),category:'Housing',who,acct:a.acct||'',freq:'monthly',date:fd(n),end:'',note:'HOA dues'})}});
  return out}
const allItems=()=>state.items.concat(assetItems(),salaryItems(),typeof investItems==='function'?investItems():[]);
function recurringTotals(){let inc=0,exp=0,incYear=0,extraYear=0;const cats={};
  allItems().filter(running).forEach(i=>{const v=pm(i);if(i.type==='income'){inc+=v;incYear+=py(i);if(baseN(i))extraYear+=py(i)-v*12}else{exp+=v;const c=i.category||'Uncategorized';cats[c]=(cats[c]||0)+v}});
  return{inc,exp,net:inc-exp,cats,incYear,extraYear}}
function promoMonths(endStr){if(!endStr)return 0;const e=pd(endStr);let k=0;while(k<600&&monthAt(k+1)<=e)k++;return k}
// Intro (promo) APR on a card: null when there is none or it is over
function cardIntro(c){return c.promoApr===''||c.promoApr==null||!c.promoEnd||pd(c.promoEnd)<=todayD()?null:{apr:+c.promoApr,end:c.promoEnd,months:promoMonths(c.promoEnd)}}
const cardRate=c=>{const p=cardIntro(c);return p?p.apr:+c.apr||0};
// Cards + other debts as one list for the payoff engine
function allDebts(){const order=state.debtOrder;
  const rank=id=>{const i=order.indexOf(id);return i<0?1e6:i};
  return [...state.cards.filter(c=>+c.balance>0).map(c=>({id:c.id,name:c.name+(c.last4?' ••'+c.last4:''),kind:'Card',balance:+c.balance,apr:+c.apr||0,min:+c.min||0,limit:+c.limit||0,
      promoApr:(cardIntro(c)||{apr:null}).apr,promoMonths:promoMonths(c.promoEnd),promoEnd:cardIntro(c)?c.promoEnd:''})),
    ...state.debts.filter(d=>+d.balance>0).map(d=>({id:d.id,name:d.name,kind:'Loan / other',balance:+d.balance,apr:+d.apr||0,min:+d.min||0,limit:0})),
    ...state.assets.filter(a=>a.showDebt!==false).map(a=>({a,S:assetStatus(a)})).filter(({S})=>S&&!S.err&&!S.paidOff)
      .map(({a,S})=>({id:'asset:'+a.id,asset:a.id,name:a.name+' '+loanWord(a),kind:a.kind==='home'?'Home loan':a.kind==='vehicle'?'Vehicle loan':'Loan',balance:S.bal,apr:S.apr,min:r2(S.pay+S.extra),limit:0}))]
    .map(d=>({...d,rank:rank(d.id)}))}
function plans(){const debts=allDebts(),extra=+state.debtExtra||0,P={};
  Object.keys(DebtPlan.STRATEGIES).forEach(k=>P[k]=DebtPlan.plan(debts,extra,k));P.minimum=DebtPlan.plan(debts,0,'minimum');return{debts,P}}
const curMethod=()=>DebtPlan.STRATEGIES[state.debtMethod]?state.debtMethod:'snowball';
function nextDue(day){if(!day)return null;const t=todayD();let d=new Date(t.getFullYear(),t.getMonth(),Math.min(day,new Date(t.getFullYear(),t.getMonth()+1,0).getDate()));
  if(d<t)d=new Date(t.getFullYear(),t.getMonth()+1,Math.min(day,new Date(t.getFullYear(),t.getMonth()+2,0).getDate()));return d}

// ---------- render ----------
// Pages kept in their own files (bills.js, networth.js, whatif.js, invest.js) register a render function in EXTRA_RENDER.
const EXTRA_RENDER=[],DASH_TILES=[];  // DASH_TILES: kept for page files; the Dashboard now shows only income, expenses and net
function render(){renderAccounts();renderPay();renderDashboard();renderRecurring();renderCards();renderDebts();renderAssets();renderLoan();EXTRA_RENDER.forEach(f=>f())}

function renderDashboard(){
  const today=todayD(),rt=recurringTotals();
  $('today').textContent=today.toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric',year:'numeric'});
  // upcoming
  const to30=new Date(today);to30.setDate(to30.getDate()+30);
  const items=allItems(),up=[];items.forEach(i=>occurrences(i,today,to30).forEach(d=>up.push({d,i})));up.sort((a,b)=>a.d-b.d);
  $('upcoming').innerHTML=up.map(({d,i})=>`<tr><td class="sub2">${d.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'})}</td><td>${esc(i.name)}<div class="sub2">${esc(i.category)}</div></td><td class="num ${i.type==='income'?'inc':'exp'}">${money(signedOn(i,d))}</td></tr>`).join('')||'<tr><td class="muted">Nothing in the next 30 days.</td></tr>';
  const n30=up.reduce((s,{i,d})=>s+signedOn(i,d),0);
  // cards due
  const due=state.cards.filter(c=>c.dueDay&&+c.balance>0).map(c=>({c,d:nextDue(+c.dueDay)})).sort((a,b)=>a.d-b.d);
  $('cardsDue').innerHTML=due.map(({c,d})=>`<tr><td class="sub2">${d.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'})}</td><td>${esc(c.name)}${c.last4?` <span class="sub2">••${esc(c.last4)}</span>`:''}<div class="sub2">balance ${money(+c.balance)}</div></td><td class="num">${money(+c.min)} <div class="sub2">minimum</div></td></tr>`).join('')
    ||`<tr><td class="muted">${state.cards.length?'Add a due day to your cards to see them here.':'No cards yet. Add them on the Credit cards page.'}</td></tr>`;
  // projection, starting today (earlier items this month are assumed to be in the starting balance)
  const start=r2(spendable()),nSp=state.accounts.filter(a=>!a.protect).length;
  $('startNote').innerHTML=state.accounts.length?`Starts from <b>${money(start)}</b> in ${nSp} spendable account${nSp===1?'':'s'}${protectedTotal()?`, not counting ${money(protectedTotal())} in do-not-touch savings`:''}. <a href="#accounts">Update balances</a>`:'Starts from $0. <a href="#accounts">Add your checking account</a> to start from your real balance.';
  const H=+$('horizon').value,P=projectMonths(items,start,H);
  $('proj').innerHTML=P.map((r,k)=>`<tr class="mrow" onclick="this.classList.toggle('open');this.nextElementSibling.hidden=!this.nextElementSibling.hidden"><td>${r.a.toLocaleDateString(undefined,{month:'long',year:'numeric'})}${k===0?' <span class="pill">from today</span>':''}</td><td class="num inc">${money(r.mi)}${r.mx?`<div class="sub2 xtra">incl. ${money(r.mx)} extra paycheck</div>`:''}</td><td class="num">${money(r.me)}</td><td class="num ${r.net>=0?'inc':'exp'}">${money(r.net)}</td><td class="num ${r.bal>=0?'':'exp'}">${money(r.bal)}</td></tr>
    <tr class="detail" hidden><td colspan="5">${r.lines.length?'<ul>'+r.lines.map(({d,i,extra})=>`<li>${d.toLocaleDateString(undefined,{month:'short',day:'numeric'})} ${esc(i.name)}${extra?' <span class="pill xpill">extra paycheck</span>':''} <span class="${i.type==='income'?'inc':'exp'}">${money(signedOn(i,d))}</span></li>`).join('')+'</ul>':'<span class="muted">Nothing scheduled.</span>'}</td></tr>`).join('')
    +`<tr class="total"><th>Total</th><th class="num">${money(P.reduce((s,r)=>s+r.mi,0))}</th><th class="num">${money(P.reduce((s,r)=>s+r.me,0))}</th><th class="num">${money(P.reduce((s,r)=>s+r.net,0))}</th><th class="num">${money(P[P.length-1].bal)}</th></tr>`;
  const low=P.reduce((m,r)=>r.bal<m.bal?r:m,P[0]),last=P[P.length-1],neg=P.find(r=>r.bal<0);
  $('pstats').innerHTML=`<div><span>Balance after ${H} months</span><strong class="${last.bal>=0?'':'exp'}">${money(last.bal)}</strong></div>
    <div><span>Lowest point</span><strong class="${low.bal>=0?'':'exp'}">${money(low.bal)}</strong> <span>${ml(low.a)}</span></div>
    <div><span>Average monthly net</span><strong class="${last.bal-start>=0?'inc':'exp'}">${money((last.bal-start)/H)}</strong></div>`;
  $('pwarn').hidden=!neg;if(neg)$('pwarn').textContent=`Heads up: your balance drops below zero in ${ml(neg.a)}.`;
  $('pchart').innerHTML=chart(P);
  // the Coming up and Card payments lists show on the Dashboard and on Bills checklist / Credit cards
  $('upcomingD').innerHTML=$('upcoming').innerHTML;$('cardsDueD').innerHTML=$('cardsDue').innerHTML;
  // Dashboard: just the basic equation, income minus expenses (everything else lives on its own page)
  $('dashTiles').innerHTML=tile('Monthly income',money(rt.inc),'inc',rt.extraYear?'2 paychecks a month':'recurring')+tile('Monthly expenses',money(rt.exp),'','recurring')+tile('Monthly net',money(rt.net),rt.net>=0?'inc':'exp','income minus expenses');
  // Debt section: total balance falling month by month on the plan picked on Debt paydown (same method and extra per month)
  {const {debts,P:DP}=plans(),m=curMethod(),cur=DP[m],tot=r2(debts.reduce((x,d)=>x+d.balance,0));$('dashDebt').hidden=!debts.length;
   if(debts.length){const pts=[{a:monthAt(0),bal:tot},...cur.months.map((r,k)=>({a:monthAt(k+1),bal:r.balance}))];
    $('ddStats').innerHTML=`<div><span>Total debt today</span><strong class="exp">${money(tot)}</strong></div><div><span>Debt-free</span><strong class="${cur.finished?'inc':'exp'}">${cur.finished?mName(cur.monthsToPayoff):'not on this plan'}</strong> <span>${cur.finished?`${cur.monthsToPayoff} months`:'payments don’t cover the interest'}</span></div>`
      +`<div><span>Interest still to pay</span><strong>${money(cur.totalInterest)}</strong></div><div><span>Plan</span><strong>${esc(DebtPlan.STRATEGIES[m].label)}</strong> <span>${money(+state.debtExtra||0)} extra a month</span></div>`;
    const cs=getComputedStyle(document.documentElement);
    $('ddChart').innerHTML=lineChart({labels:pts.map((r,k)=>r.a.toLocaleDateString(undefined,{month:'short'})+(pts.length>12||r.a.getMonth()===0||k===0?" '"+String(r.a.getFullYear()).slice(2):'')),
      series:[{name:'Total debt',color:cs.getPropertyValue('--exp').trim(),vals:pts.map(r=>r.bal),width:3}],aria:'Total debt balance over time'})}}
}
// Month-by-month projection from today: income, expenses, extra paychecks and running balance.
// Used by the Dashboard, What-if scenarios and the long-range forecast (lean: skip the per-month line list).
// An item may carry `after` (YYYY-MM-DD): occurrences before it are skipped (used by what-if amount changes).
const occ=(i,from,to)=>{const o=occurrences(i,from,to);return i.after?o.filter(d=>d>=pd(i.after)):o};
function projectMonths(items,start,H,lean){const today=todayD();let bal=r2(start);const P=[];
  for(let k=0;k<H;k++){const a=new Date(today.getFullYear(),today.getMonth()+k,1),b=new Date(today.getFullYear(),today.getMonth()+k+1,0);
    const from=k===0?today:a;let mi=0,me=0,mx=0;const lines=[];
    items.forEach(i=>{const n=baseN(i),xs=n?occ(i,a,b).slice(n).map(d=>d.getTime()):[];
      occ(i,from,b).forEach(d=>{const extra=xs.includes(d.getTime());if(!lean)lines.push({d,i,extra});if(i.type==='income'){mi+=amt(i,d);if(extra)mx+=amt(i,d)}else me+=amt(i,d)})});
    lines.sort((x,y)=>x.d-y.d);mi=r2(mi);me=r2(me);mx=r2(mx);bal=r2(bal+mi-me);
    P.push({a,mi,me,mx,net:mi-me,bal,lines})}
  return P}
// Bars for monthly income and expenses, line for running balance
function chart(P){
  const W=900,Hh=280,L=70,R=12,T=12,B=46,iw=W-L-R,ih=Hh-T-B,cs=getComputedStyle(document.documentElement);
  const ci=cs.getPropertyValue('--mint-2').trim(),ce=cs.getPropertyValue('--exp').trim(),ca=cs.getPropertyValue('--ink').trim();
  const v=P.flatMap(r=>[r.mi,r.me,r.bal,0]);let mx=Math.max(...v),mn=Math.min(...v);if(mx===mn)mx=mn+1;
  const y=n=>T+ih-(n-mn)/(mx-mn)*ih,bw=iw/P.length,w=Math.max(3,bw*.32),cx=k=>L+bw*k+bw/2;
  const short=n=>{const a=Math.abs(n);return(n<0?'-':'')+'$'+(a>=1e3?(a/1e3).toFixed(a>=1e4?0:1)+'k':Math.round(a))};
  let s=`<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Projected income, expenses and running balance" style="stroke:none">`;
  for(let g=0;g<=4;g++){const n=mn+(mx-mn)*g/4;s+=`<line x1="${L}" x2="${W-R}" y1="${y(n)}" y2="${y(n)}" stroke="currentColor" stroke-opacity=".1"/><text x="${L-8}" y="${y(n)+4}" text-anchor="end" font-size="11" fill="currentColor" fill-opacity=".6">${short(n)}</text>`}
  s+=`<line x1="${L}" x2="${W-R}" y1="${y(0)}" y2="${y(0)}" stroke="currentColor" stroke-opacity=".45"/>`;
  const every=Math.ceil(P.length/12);
  const cx2='#e0a526',anyX=P.some(r=>r.mx);
  P.forEach((r,k)=>{const base=r.mi-(r.mx||0);s+=`<rect x="${cx(k)-w-1}" y="${y(base)}" width="${w}" height="${Math.max(0,y(0)-y(base))}" fill="${ci}" rx="2"><title>${ml(r.a)} income ${money(r.mi)}${r.mx?' (incl. '+money(r.mx)+' extra paycheck)':''}</title></rect>`+(r.mx?`<rect x="${cx(k)-w-1}" y="${y(r.mi)}" width="${w}" height="${Math.max(0,y(base)-y(r.mi))}" fill="${cx2}" rx="2"><title>${ml(r.a)} extra paycheck ${money(r.mx)}</title></rect>`:'')+`<rect x="${cx(k)+1}" y="${y(r.me)}" width="${w}" height="${Math.max(0,y(0)-y(r.me))}" fill="${ce}" rx="2"><title>${ml(r.a)} expenses ${money(r.me)}</title></rect>`;
    if(k%every===0)s+=`<text x="${cx(k)}" y="${Hh-B+16}" text-anchor="middle" font-size="11" fill="currentColor" fill-opacity=".6">${r.a.toLocaleDateString(undefined,{month:'short'})}${r.a.getMonth()===0||k===0?" '"+String(r.a.getFullYear()).slice(2):''}</text>`});
  s+=`<polyline points="${P.map((r,k)=>cx(k)+','+y(r.bal)).join(' ')}" fill="none" stroke="${ca}" stroke-width="2.5" stroke-linejoin="round"/>`;
  P.forEach((r,k)=>s+=`<circle cx="${cx(k)}" cy="${y(r.bal)}" r="3.5" fill="${r.bal<0?ce:ca}"><title>${ml(r.a)} balance ${money(r.bal)}</title></circle>`);
  const ly=Hh-10;s+=`<g font-size="12" fill="currentColor"><rect x="${L}" y="${ly-9}" width="10" height="10" fill="${ci}"/><text x="${L+14}" y="${ly}">Income</text><rect x="${L+80}" y="${ly-9}" width="10" height="10" fill="${ce}"/><text x="${L+94}" y="${ly}">Expenses</text><line x1="${L+170}" x2="${L+188}" y1="${ly-4}" y2="${ly-4}" stroke="${ca}" stroke-width="2.5"/><text x="${L+193}" y="${ly}">Running balance</text>${anyX?`<rect x="${L+310}" y="${ly-9}" width="10" height="10" fill="${cx2}"/><text x="${L+324}" y="${ly}">Extra paycheck</text>`:''}</g>`;
  return s+'</svg>'}

const amtCell=x=>{const i=rateOn(x,todayD());return(i.monthly&&i.freq==='monthly'?`${money(Math.min(...i.monthly))}–${money(Math.max(...i.monthly))}<div class="sub2">varies by season</div>`:money(+i.amount))+(x.was?priceNote(x):'')};
function renderRecurring(){
  const today=todayD(),rt=recurringTotals();
  const all=allItems(),rec=all.filter(running),yr=today.getFullYear();
  const nExp=rec.filter(i=>i.type==='expense').length;
  $('recTiles').innerHTML=tile('Per month',money(rt.exp),'exp',`${nExp} recurring expenses`)+tile('Per year',money(rt.exp*12),'exp','at today’s amounts')
    +tile('Income per month',money(rt.inc),'inc',rt.extraYear?`2 paychecks a month · ${money(rt.incYear)} a year incl. ${money(rt.extraYear)} in extra paychecks`:money(rt.incYear)+' a year')+tile('Left each month',money(rt.net),rt.net>=0?'inc':'exp',rt.inc?pct(rt.exp/rt.inc)+' of income goes to bills':'');
  const top=Object.entries(rt.cats).sort((a,b)=>b[1]-a[1])[0];
  $('recLede').innerHTML=nExp?`Your recurring bills come to <b>${money(rt.exp)}</b> a month, or <b>${money(rt.exp*12)}</b> a year.${top?` The biggest category is <b>${esc(top[0])}</b> at ${money(top[1])} a month.`:''} Everything here feeds the <a href="#projection">projection</a>.`:'Add the bills and income that repeat, like rent, phone, insurance and paychecks. Everything here feeds the <a href="#projection">projection</a>.';
  const f=$('filter').value,wsel=$('whoFilter'),wf=wsel.value||'all';whoOptions(wsel,true);wsel.value=wf;const asel=$('acctFilter');acctOptions(asel,true);const af=asel.value;
  const items=all.filter(i=>f==='all'||i.type===f||(f==='once'&&i.freq==='once')||(f==='recurring'&&i.freq!=='once'&&(!i.end||activeIn(i,yr)))||(f==='ended'&&i.freq!=='once'&&(i.canceled||!running(i)))).filter(i=>wf==='all'||(i.who||'')===wf).filter(i=>af==='all'||(i.acct||'')===af)
    .sort((a,b)=>a.type.localeCompare(b.type)||pm(b)-pm(a)||a.date.localeCompare(b.date));
  $('itemCount').textContent=items.length;
  $('list').innerHTML=items.map(i=>`<tr class="${i.freq!=='once'&&!running(i)?'stopped':i.end&&pd(i.end)<today?'ended':''}"><td>${esc(i.name)} ${statusPill(i)}${i.asset||i.salary||i.invest?' <span class="pill gold">linked</span>':''}${i.note?`<div class="sub2">${esc(i.note)}</div>`:''}${i.asset||i.salary||i.invest||i.freq==='once'?'':`<div class="acts">${i.freq!=='once'&&(running(i)||!i.canceled)?`<button class="link" onclick="openAct('${i.id}','amount')">Change amount</button>`:''}${i.canceled?`<button class="link" onclick="undoCancel('${i.id}')">Undo cancel</button>`:i.type==='expense'&&running(i)?`<button class="link" onclick="openAct('${i.id}','cancel')">Cancel</button>`:''}</div>`}</td>
    <td class="${i.type==='income'?'inc':'exp'}">${i.type==='income'?'Income':'Expense'}</td><td>${esc(i.category)}</td><td>${esc(whoName(i.who))||'<span class="sub2">—</span>'}</td><td>${esc(acctName(i.acct))||'<span class="sub2">—</span>'}</td><td>${FREQ[i.freq]}${i.monthly&&i.freq==='monthly'?' <span class="pill gold">seasonal</span>':''}</td>
    <td>${i.freq==='once'?nice(i.date):'from '+nice(i.date)+(i.end&&!i.canceled?' to '+nice(i.end):'')}</td>
    <td class="num ${i.type==='income'?'inc':'exp'}">${amtCell(i)}</td><td class="num">${running(i)?money(pm(i)):'—'}</td><td class="num">${running(i)?money(py(i)):i.freq==='once'||!activeIn(i,yr)?'—':`${money(yearCharges(i,yr).sum)}<div class="sub2">in ${yr}</div>`}</td>
    <td>${i.invest?`<button class="link" onclick="openInvest('${i.invest}')">Edit account</button>`:i.salary?`<button class="link" onclick="openSalary('${i.salary}')">Edit salary</button>`:i.asset?`<button class="link" onclick="openAsset('${i.asset}')">Edit in profile</button>`:`<button class="link" onclick="edit('${i.id}')">Edit</button><button class="link" onclick="dup('${i.id}')">Copy</button><button class="link" onclick="del('${i.id}')">Delete</button>`}</td></tr>`).join('');
  $('empty').hidden=items.length>0;$('empty').textContent=all.length?'Nothing matches this filter.':'No items yet. Add your income and bills above.';
  renderSeasonal(rec);
  const P=state.people,n=P.length,by=Object.fromEntries(P.map(p=>[p.id,{own:0,shared:0,inc:0}]));let unset=0,unsetInc=0;
  rec.forEach(i=>{const v=pm(i);if(i.type==='income'){if(i.who==='both')P.forEach(p=>by[p.id].inc+=v/n);else if(by[i.who])by[i.who].inc+=v;else unsetInc+=v}
    else{if(i.who==='both')P.forEach(p=>by[p.id].shared+=v/n);else if(by[i.who])by[i.who].own+=v;else unset+=v}});
  $('whoTable').innerHTML=P.map(p=>{const b=by[p.id];return `<tr><td><b>${esc(p.name)}</b></td><td class="num">${money(b.own)}</td><td class="num">${money(b.shared)}</td><td class="num exp">${money(b.own+b.shared)}</td><td class="num inc">${money(b.inc)}</td></tr>`}).join('')
    +(unset||unsetInc?`<tr><td>Not set <span class="sub2">edit items to pick whose</span></td><td class="num">${money(unset)}</td><td></td><td class="num exp">${money(unset)}</td><td class="num inc">${money(unsetInc)}</td></tr>`:'');
  const cats=Object.entries(rt.cats).sort((a,b)=>b[1]-a[1]);
  $('catTable').innerHTML=cats.map(([c,v])=>`<tr><td>${esc(c)}</td><td class="num">${money(v)}</td><td class="num">${money(v*12)}</td><td><span class="bar"><i style="width:${rt.exp?v/rt.exp*100:0}%;background:var(--mint-2)"></i></span>${rt.exp?pct(v/rt.exp):''}</td></tr>`).join('')
    +(cats.length?`<tr class="total"><th>Total</th><th class="num">${money(rt.exp)}</th><th class="num">${money(rt.exp*12)}</th><th></th></tr>`:'<tr><td class="muted">No recurring expenses yet.</td></tr>');
}
function renderSeasonal(rec){
  const seas=rec.filter(i=>i.freq==='monthly'&&i.monthly);$('seasSection').hidden=!seas.length;if(!seas.length)return;
  const ks=Array.from({length:12},(_,k)=>monthAt(k)),cm=new Date().getMonth();
  $('seasHead').innerHTML=`<tr><th>Bill</th>${ks.map((d,k)=>`<th class="num${k===0?' now':''}">${Season.MONTHS[d.getMonth()]}${d.getMonth()===0||k===0?" '"+String(d.getFullYear()).slice(2):''}</th>`).join('')}<th class="num">Even</th></tr>`;
  const row=(n,vals,avg,cls)=>`<tr class="${cls||''}"><td>${n}</td>${vals.map((v,k)=>`<td class="num${k===0?' now':''}">${money0(v)}</td>`).join('')}<td class="num">${money0(avg)}</td></tr>`;
  const at=(i,d)=>i.end&&d>pd(i.end)?0:Season.amountOn(rateOn(i,new Date(d.getFullYear(),d.getMonth(),Math.min(pd(i.date).getDate(),28))),d);
  const tot=ks.map(d=>seas.reduce((s,i)=>s+at(i,d),0));
  $('seasBody').innerHTML=seas.map(i=>row(esc(i.name),ks.map(d=>at(i,d)),pm(i))).join('')+(seas.length>1?row('<b>Total</b>',tot,tot.reduce((a,b)=>a+b,0)/12,'total'):'');
  // stacked bars of seasonal bills per month
  const W=900,H=220,L=50,T=30,B=30,iw=W-L-10,ih=H-T-B,mx=Math.max(...tot,1),bw=iw/12,cols=['#2cc584','#23272b','#2563eb','#d97706','#7c3aed','#c53030'];
  let s=`<svg viewBox="0 0 ${W} ${H}" style="stroke:none" role="img" aria-label="Seasonal bills by month">`;
  [0,.5,1].forEach(g=>s+=`<line x1="${L}" x2="${W-10}" y1="${T+ih-g*ih}" y2="${T+ih-g*ih}" stroke="currentColor" stroke-opacity=".1"/><text x="${L-6}" y="${T+ih-g*ih+4}" font-size="11" text-anchor="end" fill="currentColor" fill-opacity=".6">${money0(mx*g)}</text>`);
  ks.forEach((d,k)=>{let y=T+ih;seas.forEach((i,j)=>{const h=at(i,d)/mx*ih;y-=h;s+=`<rect x="${L+bw*k+bw*.18}" y="${y}" width="${bw*.64}" height="${h}" fill="${cols[j%cols.length]}"><title>${esc(i.name)} ${Season.MONTHS[d.getMonth()]} ${money(at(i,d))}</title></rect>`});
    s+=`<text x="${L+bw*k+bw/2}" y="${H-10}" font-size="11" text-anchor="middle" fill="currentColor" fill-opacity=".6">${Season.MONTHS[d.getMonth()]}</text>`});
  s+=`<g font-size="12" fill="currentColor">${seas.map((i,j)=>`<rect x="${L+j*150}" y="0" width="10" height="10" fill="${cols[j%cols.length]}"/><text x="${L+14+j*150}" y="9">${esc(i.name).slice(0,18)}</text>`).join('')}</g>`;
  $('seasChart').innerHTML=s+'</svg>'}
function resetForm(){editing=null;$('form').reset();whoOptions($('fWho'));$('fWho').value='both';setAcct($('fAcct'),'');setCat('');$('fFreq').value='monthly';$('fDate').value=fd(new Date());$('saveBtn').textContent='Add';$('formTitle').textContent='Add an item';$('cancelBtn').hidden=true;setMonths([]);syncFreq();syncAmtFrom()}
$('fPattern').innerHTML=Object.entries(Season.PATTERNS).map(([k,p])=>`<option value="${k}">${p.label}</option>`).join('');
$('fMonths').innerHTML=Season.MONTHS.map((m,i)=>`<label>${m}<input type="number" step="0.01" min="0" data-m="${i}"></label>`).join('');
const monthInputs=()=>[...document.querySelectorAll('#fMonths input')];
function setMonths(v,est){monthInputs().forEach((el,i)=>{el.value=v[i]??'';el.classList.toggle('est',!!(est&&est[i]))});seasAvg()}
function seasAvg(){const v=monthInputs().map(el=>el.value);const n=v.filter(x=>x!=='').length;$('seasAvg').textContent=n===12?`Average ${money(Season.average(v.map(Number)))} a month`:n?`${12-n} month${12-n>1?'s':''} blank`:''}
function guessPattern(){const n=($('fName').value+' '+catValue()).toLowerCase();return /gas|propane|furnace/.test(n)?'gasHeat':/water|sewer|trash/.test(n)?'water':/electric|power|energy/.test(n)?'electricAC':'flat'}
function filledMonths(){const v=monthInputs().map(el=>el.value);return Season.fill(v,$('fPattern').value,parseFloat($('fAmt').value)||0)}
$('fillBtn').onclick=()=>{const before=monthInputs().map(el=>el.value==='');setMonths(filledMonths(),before)};
$('fMonths').oninput=e=>{e.target.classList.remove('est');seasAvg()};
$('fSeas').onchange=()=>{if($('fSeas').checked&&!$('fPattern').dataset.touched)$('fPattern').value=guessPattern();syncFreq()};
$('fPattern').onchange=()=>{$('fPattern').dataset.touched=1};
function syncFreq(){const once=$('fFreq').value==='once',monthly=$('fFreq').value==='monthly';$('endWrap').style.visibility=once?'hidden':'visible';$('dateLbl').textContent=once?'Date':'Start / first date';
  $('seasWrap').hidden=!monthly;const on=monthly&&$('fSeas').checked;$('seasPanel').hidden=!on;$('amtLbl').textContent=on?'Average bill ($)':'Amount ($)';$('fAmt').required=!on}
function fill(i){$('fType').value=i.type;$('fName').value=i.name;$('fAmt').value=i.amount;setCat(i.category||'');$('fWho').value=i.who||'both';setAcct($('fAcct'),i.acct||'');$('fFreq').value=i.freq;$('fDate').value=i.date;$('fEnd').value=i.end||'';$('fNote').value=i.note||'';
  $('fSeas').checked=!!i.monthly;$('fPattern').value=i.pattern||'flat';$('fPattern').dataset.touched=i.monthly?1:'';setMonths(i.monthly||[]);syncFreq()}
// Editing a recurring item's amount: a start date keeps earlier charges at the old amount; blank corrects them too
function syncAmtFrom(){const o=editing&&state.items.find(x=>x.id===editing),on=!!o&&o.freq!=='once'&&$('fFreq').value!=='once'&&!$('fSeas').checked&&!o.monthly&&$('fAmt').value!==''&&+$('fAmt').value!==+o.amount&&o.date<fd(todayD());
  if(on&&$('amtFromWrap').hidden)$('fAmtFrom').value=fd(todayD());$('amtFromWrap').hidden=!on;
  if(on)$('amtFromHint').textContent=o.was?`Blank corrects charges since ${nice(o.was[o.was.length-1].until)} too`:'Blank corrects past charges too'}
$('fAmt').oninput=syncAmtFrom;$('fSeas').addEventListener('change',syncAmtFrom);$('fFreq').addEventListener('change',syncAmtFrom);
window.edit=id=>{const i=state.items.find(x=>x.id===id);editing=id;fill(i);syncAmtFrom();$('saveBtn').textContent='Save changes';$('formTitle').textContent='Edit item';$('cancelBtn').hidden=false;$('form').scrollIntoView({behavior:'smooth'})};
window.dup=id=>{const i=state.items.find(x=>x.id===id);resetForm();fill(i);$('fName').value=i.name+' (copy)';if(i.canceled)$('fEnd').value='';$('form').scrollIntoView({behavior:'smooth'})};
window.del=id=>{const i=state.items.find(x=>x.id===id);if(confirm(`Delete "${i.name}"?`)){state.items=state.items.filter(x=>x.id!==id);if(editing===id)resetForm();save()}};
const newId=p=>p+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
$('form').onsubmit=e=>{e.preventDefault();
  let it={id:editing||newId(''),type:$('fType').value,name:$('fName').value.trim(),amount:r2(parseFloat($('fAmt').value)||0),
    category:catValue(),who:$('fWho').value,acct:$('fAcct').value,freq:$('fFreq').value,date:$('fDate').value,end:$('fFreq').value==='once'?'':$('fEnd').value,note:$('fNote').value.trim()};
  if(it.freq==='monthly'&&$('fSeas').checked){const v=monthInputs().map(el=>el.value);
    if(!v.some(x=>x!=='')&&!it.amount){alert('Type at least one past bill, or an average bill, so the months can be filled in.');return}
    it.monthly=filledMonths();it.pattern=$('fPattern').value;it.amount=Season.average(it.monthly)}
  if(it.end&&it.end<it.date){alert('End date is before the start date.');return}
  const old=editing&&state.items.find(x=>x.id===editing);
  if(old&&it.freq!=='once'){if(old.was)it.was=old.was.filter(w=>w.until>it.date);if(it.was&&!it.was.length)delete it.was;
    if(old.canceled&&it.end){it.canceled=it.end;it.endWas=old.endWas||''}
    if(!$('amtFromWrap').hidden&&$('fAmtFrom').value){const from=$('fAmtFrom').value;if(it.end&&from>it.end){alert('The new amount starts after the end date.');return}it=changeAmount({...it,amount:old.amount},it.amount,from)}}
  if(editing)state.items=state.items.map(x=>x.id===editing?it:x);else state.items.push(it);
  resetForm();save()};
$('fType').onchange=()=>{const v=catValue();setCat((CATS[$('fType').value]||[]).includes(v)?v:'')};
$('fCat').onchange=()=>{const c=$('fCat').value==='__custom';$('catCustomWrap').hidden=!c;if(c)$('fCatCustom').focus()};
function renderPeople(){$('peopleList').innerHTML=state.people.map((p,i)=>`<div class="inline"><input data-pid="${p.id}" value="${esc(p.name)}" required maxlength="30" style="flex:1">${state.people.length>1?`<button type="button" class="link" onclick="removePerson('${p.id}')">Remove</button>`:''}</div>`).join('')}
$('addPerson').onclick=()=>{state.people.push({id:newId('p'),name:'Person '+(state.people.length+1)});renderPeople()};
window.removePerson=id=>{const used=state.items.filter(i=>i.who===id).length;if(!confirm(`Remove ${whoName(id)}?`+(used?` Their ${used} item${used>1?'s':''} will show as "Not set".`:'')))return;state.people=state.people.filter(p=>p.id!==id);state.items.concat(state.assets).forEach(i=>{if(i.who===id)i.who=''});save();renderPeople()};
$('peopleForm').onsubmit=e=>{e.preventDefault();document.querySelectorAll('#peopleList input').forEach(el=>{const p=state.people.find(x=>x.id===el.dataset.pid);if(p)p.name=el.value.trim()||p.name});save();resetForm();renderPeople();$('peopleMsg').textContent='Saved.'};
$('cancelBtn').onclick=resetForm;$('fFreq').onchange=syncFreq;$('filter').onchange=render;$('whoFilter').onchange=render;$('acctFilter').onchange=render;$('horizon').onchange=render;


// ---------- bank accounts ----------
// account: {id,name,type checking|savings,balance,asOf,who,note,protect}. Savings start out "do not touch" (protect),
// which keeps them out of the projection's starting balance and everything that counts money you can spend.
let editingAcct=null;
function renderAccounts(){const A=state.accounts,sp=spendable(),pr=protectedTotal(),oldest=A.filter(a=>a.asOf).sort((x,y)=>x.asOf.localeCompare(y.asOf))[0];
  $('acTiles').innerHTML=tile('Spendable',money(sp),'inc',(n=>`${n} account${n===1?'':'s'}, used by the projection`)(A.filter(a=>!a.protect).length))+tile('Do not touch',money(pr),'',(n=>`${n} account${n===1?'':'s'}, left out of spending`)(A.filter(a=>a.protect).length))+tile('Total in the bank',money(sp+pr),'',A.length+' account'+(A.length===1?'':'s'));
  $('acLede').innerHTML=A.length?`You have <b>${money(sp)}</b> you can spend${pr?` and <b>${money(pr)}</b> set aside that is <b>not to be touched</b>`:''}. The projection starts from the spendable amount only.${oldest?` Oldest balance is from ${nice(oldest.asOf)}; update it when you check your bank.`:''}`
    :'Add your checking and savings accounts with today’s balances. Checking is what you can spend and is where the projection starts. Savings is marked Do not touch automatically.';
  $('acCount').textContent=A.length||'';
  $('acList').innerHTML=A.slice().sort((x,y)=>(x.protect-y.protect)||(+y.balance-+x.balance)).map(a=>`<tr><td><b>${esc(a.name)}</b>${a.protect?' <span class="dnt">Do not touch</span>':''}${a.note?`<div class="sub2">${esc(a.note)}</div>`:''}</td>
    <td>${a.type==='savings'?'Savings':'Checking'}</td><td>${esc(whoName(a.who))||'<span class="sub2">—</span>'}</td><td class="num ${a.protect?'':'inc'}">${money(+a.balance||0)}</td><td>${a.asOf?nice(a.asOf):'<span class="sub2">—</span>'}</td>
    <td><button class="link" onclick="editAcct('${a.id}')">Edit</button><button class="link" onclick="delAcct('${a.id}')">Delete</button></td></tr>`).join('')
    +(A.length>1?`<tr class="total"><th>Total</th><th></th><th></th><th class="num">${money(sp+pr)}</th><th></th><th></th></tr>`:'');
  $('acEmpty').hidden=A.length>0}
function resetAcctForm(){editingAcct=null;$('acForm').reset();whoOptions($('acWho'));$('acWho').value='both';$('acDate').value=fd(new Date());$('acType').value='checking';$('acProtect').checked=false;delete $('acProtect').dataset.touched;
  $('acSave').textContent='Add account';$('acFormTitle').textContent='Add an account';$('acCancel').hidden=true}
$('acType').onchange=()=>{if(!$('acProtect').dataset.touched)$('acProtect').checked=$('acType').value==='savings'};
$('acProtect').onchange=()=>{$('acProtect').dataset.touched=1};
window.editAcct=id=>{const a=state.accounts.find(x=>x.id===id);editingAcct=id;whoOptions($('acWho'));$('acName').value=a.name;$('acType').value=a.type;$('acBal').value=a.balance;$('acDate').value=a.asOf||'';$('acWho').value=a.who||'both';$('acNote').value=a.note||'';
  $('acProtect').checked=!!a.protect;$('acProtect').dataset.touched=1;$('acSave').textContent='Save changes';$('acFormTitle').textContent='Edit account';$('acCancel').hidden=false;$('acForm').scrollIntoView({behavior:'smooth'})};
window.delAcct=id=>{const a=state.accounts.find(x=>x.id===id);if(confirm(`Delete "${a.name}"?`)){state.accounts=state.accounts.filter(x=>x.id!==id);if(editingAcct===id)resetAcctForm();save()}};
$('acForm').onsubmit=e=>{e.preventDefault();const a={id:editingAcct||newId('b'),name:$('acName').value.trim(),type:$('acType').value,balance:r2(parseFloat($('acBal').value)||0),asOf:$('acDate').value,who:$('acWho').value,note:$('acNote').value.trim(),protect:$('acProtect').checked};
  if(editingAcct)state.accounts=state.accounts.map(x=>x.id===editingAcct?a:x);else state.accounts.push(a);resetAcctForm();save()};
$('acCancel').onclick=resetAcctForm;

// ---------- take-home pay (math and 2026 tax tables in tax.js) ----------
// salary: {id,who,label,salary,freq weekly|biweekly|semimonthly|monthly,next,status single|mfj|hoh,state,k401Pct,health,kids,otherDeps,localPct,showIncome}
// Each salary's take-home pay is added to Recurring expenses as income on its paydays (not copied, so edits carry through).
const PAYFREQ={weekly:'Weekly',biweekly:'Every 2 weeks',semimonthly:'Twice a month',monthly:'Monthly'};
const FILING={single:'Single',mfj:'Married filing jointly',hoh:'Head of household'};
let paySel=null,payEditing=null;
const payName=s=>s.label||((whoName(s.who)&&s.who!=='both'?whoName(s.who)+'’s':'My')+' paycheck');
const payEst=s=>({...Tax.estimate(s),freq:s.freq});
function salaryItems(){return state.salaries.filter(s=>s.showIncome!==false&&+s.salary>0&&s.next).map(s=>{const e=payEst(s),f=firstCheck(s,e);
  const it={id:'pay:'+s.id,salary:s.id,type:'income',name:payName(s),amount:e.check.net,category:'Paycheck',who:s.who||'',acct:s.acct||'',freq:s.freq,date:s.next,end:'',note:`Take-home from ${money0(+s.salary)} a year, ${e.year} tax estimate`};
  // New job: no paychecks before the start date, and the first one only pays for the days worked
  if(f){it.after=s.started;if(f.part<1){it.firstDate=fd(f.date);it.firstAmt=f.net}it.note+=`; job starts ${nice(s.started)}`}
  return it})}
// First paycheck of a new job: the first payday on or after the start date, prorated by the share of the pay period worked
// (or by the weeks of pay the person says it covers). Net pay of a smaller check is estimated by running the tax math on that gross.
const PERIOD_DAYS={weekly:7,biweekly:14,semimonthly:365/24,monthly:365/12};
function firstCheck(s,e){if(!s.started||!s.next||!(+s.salary>0))return null;const st=pd(s.started),to=new Date(st.getFullYear(),st.getMonth()+2,st.getDate());
  const date=occurrences({freq:s.freq,date:s.next},st,to)[0];if(!date)return null;const days=PERIOD_DAYS[s.freq]||14;
  const part=Math.max(0,Math.min(1,s.firstWeeks!==''&&s.firstWeeks!=null?(+s.firstWeeks*7)/days:Math.round((date-st)/864e5)/days));
  const ee=part<1?payEst({...s,salary:+s.salary*part}):e;return{date,part,net:part<1?r2(ee.check.net):e.check.net,gross:r2(e.check.gross*part)}}
$('pyState').innerHTML='<option value="">Choose your state…</option>'+Tax.states().map(x=>`<option value="${x.code}">${esc(x.name)}${x.none?' (no income tax)':''}</option>`).join('');
$('pyFreq').innerHTML=Object.entries(PAYFREQ).map(([k,v])=>`<option value="${k}">${v}</option>`).join('');
$('pyStatus').innerHTML=Object.entries(FILING).map(([k,v])=>`<option value="${k}">${v}</option>`).join('');
const PY_FIELDS={pyWho:'who',pyLabel:'label',pySalary:'salary',pyFreq:'freq',pyNext:'next',pyStatus:'status',pyState:'state',pyK401:'k401Pct',pyHealth:'health',pyKids:'kids',pyOther:'otherDeps',pyLocal:'localPct',pyStarted:'started',pyFirstWeeks:'firstWeeks',pyAcct:'acct'};
function payForm(){const s={id:payEditing||newId('s')};Object.entries(PY_FIELDS).forEach(([f,k])=>s[k]=$(f).value);
  ['salary','k401Pct','health','localPct','firstWeeks'].forEach(k=>s[k]=s[k]===''||s[k]==null?'':r2(parseFloat(s[k])||0));['kids','otherDeps'].forEach(k=>s[k]=s[k]===''?'':Math.max(0,parseInt(s[k])||0));
  s.label=s.label.trim();s.showIncome=$('pyShow').checked;return s}
function payTable(e){const rows=[['Gross pay','gross',''],['401(k) / retirement (pre-tax)','k401','ded'],['Health, dental, vision (pre-tax)','health','ded'],['Federal income tax','fed','tax'],['Social Security (6.2%)','ss','tax'],['Medicare (1.45%)','med','tax'],[e.noStateTax?`${e.stateName} income tax (none)`:`${e.stateName||'State'} income tax`,'state','tax'],['Local tax','local','tax']];
  const bn=BASEMONTH[e.freq],per=k=>e.check[k],mo=k=>bn?e.check[k]*bn:e.year_[k]/12,yr=k=>e.year_[k];
  return rows.filter(([,k])=>k==='gross'||k==='fed'||k==='ss'||k==='med'||k==='state'||e.year_[k]>0).map(([l,k,c])=>`<tr><td>${l}</td><td class="num ${c?'exp':''}">${c?'−':''}${money(per(k))}</td><td class="num ${c?'exp':''}">${c?'−':''}${money(mo(k))}</td><td class="num ${c?'exp':''}">${c?'−':''}${money(yr(k))}</td></tr>`).join('')
    +`<tr class="total"><th>Take-home pay</th><th class="num inc">${money(e.check.net)}</th><th class="num inc">${money(mo('net'))}</th><th class="num inc">${money(e.year_.net)}</th></tr>`}
function renderPayResult(){const s=payForm(),ok=+s.salary>0&&s.state;$('pyResult').hidden=!ok;if(!ok){$('pyHint').textContent='Enter a salary and pick a state to see your take-home pay.';return}
  const e=payEst(s);$('pyHint').textContent='';
  $('pyTable').innerHTML=payTable(e);
  $('pyTiles').innerHTML=tile('Take-home per paycheck',money(e.check.net),'inc',`${PAYFREQ[s.freq]}, ${e.periods} a year`)+tile('Take-home per month',money(payMonth(s,e)),'inc',BASEMONTH[s.freq]?`${BASEMONTH[s.freq]} paychecks · extras on top`:'average')
    +tile('Taxes per year',money(e.year_.taxes),'exp',`${pct(e.effective)} of gross`)+tile('Federal bracket',e.marginalFed+'%','',FILING[e.status].toLowerCase());
  const f=firstCheck(s,e);$('pyExtra').innerHTML=(f?`<p class="pcprev">New job starting <b>${nice(s.started)}</b>: first paycheck <b>${nice(fd(f.date))}</b>`+(f.part<1?` covers about ${Math.round(f.part*PERIOD_DAYS[s.freq]/7*10)/10} week${f.part*PERIOD_DAYS[s.freq]/7===1?'':'s'} of pay, so take-home is about <b class="inc">${money(f.net)}</b> instead of ${money(e.check.net)}.`:' is a full paycheck.')+` No paychecks are counted before then.</p>`:'')+extraHtml(s,e);
  $('pyNote').innerHTML=`Estimate using ${e.year} federal and ${esc(e.stateName)} tax rules, for a single job with standard deductions. Your actual paycheck depends on your W-4 and employer.`+(e.stateNote?` <b>${esc(e.stateNote)}</b>`:'')}
// Paydays from the start of this month through the end of next year, counted back and forward from the next payday.
const payMonth=(s,e)=>BASEMONTH[s.freq]?e.check.net*BASEMONTH[s.freq]:e.year_.net/12;
function payDays(s){if(!s.next||!['weekly','biweekly'].includes(s.freq))return[];const step=s.freq==='weekly'?7:14,t=todayD(),from=new Date(t.getFullYear(),t.getMonth(),1),to=new Date(t.getFullYear()+1,11,31);
  let d=pd(s.next);while(d>from)d=new Date(d.getFullYear(),d.getMonth(),d.getDate()-step);while(d<from)d=new Date(d.getFullYear(),d.getMonth(),d.getDate()+step);
  const out=[],st=s.started?pd(s.started):null;for(;d<=to;d=new Date(d.getFullYear(),d.getMonth(),d.getDate()+step))if(!st||d>=st)out.push(new Date(d));return out}
// Months with an extra paycheck: 3 for every 2 weeks, 5 for weekly.
function extraMonths(s){const n=s.freq==='weekly'?5:3,by={};payDays(s).forEach(d=>{const k=d.getFullYear()+'-'+d.getMonth();(by[k]=by[k]||[]).push(d)});
  return Object.values(by).filter(a=>a.length>=n)}
const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
const dshort=d=>d.toLocaleDateString('en-US',{month:'short',day:'numeric'});
function extraHtml(s,e){if(!['weekly','biweekly'].includes(s.freq)){return ''}
  if(!s.next)return '<p class="hint">Enter your next payday to see which months have an extra paycheck.</p>';
  const n=s.freq==='weekly'?5:3,X=extraMonths(s),days=payDays(s),t=todayD(),yrs=[t.getFullYear(),t.getFullYear()+1];
  const rows=X.map(a=>`<tr><td><b>${MONTHS[a[0].getMonth()]} ${a[0].getFullYear()}</b></td><td>${a.map(dshort).join(', ')}</td><td class="num inc">+${money(e.check.net)}</td></tr>`).join('');
  const counts=yrs.map(y=>{const c=days.filter(d=>d.getFullYear()===y).length;return {y,c}}),full=counts[1];
  const per=s.freq==='weekly'?52:26,odd=full.c>per?` <b>${full.y} has ${full.c} paydays instead of ${per}</b>, so you get one more check that year.`:'';
  return `<h3 style="margin:16px 0 6px">Months with ${n} paychecks</h3>`+(X.length?`<div class="scroll"><table><thead><tr><th>Month</th><th>Paydays</th><th class="num">Extra take-home</th></tr></thead><tbody>${rows}</tbody></table></div>`:'<p class="muted">None between now and the end of next year.</p>')
    +`<p class="hint">Based on your next payday, ${nice(s.next)}. Your monthly budget counts ${BASEMONTH[s.freq]} paychecks (${money(payMonth(s,e))}); each extra check of about ${money(e.check.net)} comes on top and shows as an extra paycheck on its real date in the projection.${odd}</p>`}
function renderPay(){const L=state.salaries.map(s=>({s,e:+s.salary>0&&s.state?payEst(s):null}));
  const mon=L.reduce((a,{s,e})=>a+(e?payMonth(s,e):0),0),hasX=L.some(({s})=>BASEMONTH[s.freq]);
  const net=L.reduce((a,{e})=>a+(e?e.year_.net:0),0),tax=L.reduce((a,{e})=>a+(e?e.year_.taxes:0),0),gross=L.reduce((a,{e})=>a+(e?e.year_.gross:0),0);
  $('payTiles').innerHTML=tile('Take-home per month',money(mon),'inc',`${L.length} salar${L.length===1?'y':'ies'}`+(hasX?' · extra paychecks on top':''))+tile('Take-home per year',money(net),'inc','')+tile('Taxes per year',money(tax),'exp',gross?pct(tax/gross)+' of gross':'')+tile('Gross per year',money(gross),'','before taxes and deductions');
  $('payLede').innerHTML=L.length?`Your household takes home about <b>${money(mon)}</b> a month${hasX?' (2 paychecks each; the 3rd paycheck months are extra)':''} from <b>${money0(gross)}</b> in salary, after <b>${money(tax)}</b> a year in taxes. Each paycheck shows up on Recurring expenses as income on its paydays.`
    :'Enter a yearly salary and your state to see what each paycheck brings home after federal, Social Security, Medicare and state taxes. The take-home pay then shows up as income on Recurring expenses and in the projection.';
  $('payCount').textContent=L.length||'';
  $('payList').innerHTML=L.map(({s,e})=>`<tr class="${s.id===paySel?'sel':''}"><td><b>${esc(payName(s))}</b><div class="sub2">${esc(whoName(s.who)||'')}${e?' · '+esc(e.stateName):''}</div></td><td class="num">${money0(+s.salary||0)}</td><td>${PAYFREQ[s.freq]||''}${s.next?`<div class="sub2">next ${nice(s.next)}</div>`:''}${(()=>{const X=extraMonths(s);return X.length?`<div class="sub2">${s.freq==='weekly'?5:3} checks: ${X.map(a=>MONTHS[a[0].getMonth()].slice(0,3)+' ’'+String(a[0].getFullYear()).slice(2)).join(', ')}</div>`:''})()}</td>
    <td class="num inc">${e?money(e.check.net):'—'}</td><td class="num">${e?money(e.year_.net):'—'}</td><td class="num exp">${e?money(e.year_.taxes):'—'}<div class="sub2">${e?pct(e.effective):''}</div></td>
    <td><button class="link" onclick="openSalary('${s.id}')">Open</button><button class="link" onclick="delSalary('${s.id}')">Delete</button></td></tr>`).join('');
  $('payEmpty').hidden=L.length>0}
function fillPay(s){whoOptions($('pyWho'));acctOptions($('pyAcct'));Object.entries(PY_FIELDS).forEach(([f,k])=>$(f).value=s[k]??'');$('pyWho').value=s.who||'both';$('pyShow').checked=s.showIncome!==false;renderPayResult()}
function nextFriday(){const d=todayD();d.setDate(d.getDate()+((5-d.getDay()+7)%7||7));return fd(d)}
$('payAdd').onclick=()=>{payEditing=null;paySel=null;fillPay({freq:'biweekly',status:'single',state:'MO',next:nextFriday(),showIncome:true,who:(state.people.find(p=>!state.salaries.some(s=>s.who===p.id))||{}).id||'both'});
  $('pyFormTitle').textContent='Add a salary';$('pySave').textContent='Add';$('pyDel').hidden=true;$('pyFormSec').hidden=false;renderPay();$('pyFormSec').scrollIntoView({behavior:'smooth'})};
window.openSalary=id=>{const s=state.salaries.find(x=>x.id===id);if(!s)return;payEditing=id;paySel=id;fillPay(s);$('pyFormTitle').textContent='Edit '+payName(s);$('pySave').textContent='Save changes';$('pyDel').hidden=false;$('pyFormSec').hidden=false;
  renderPay();if(location.hash!=='#pay')location.hash='#pay';setTimeout(()=>$('pyFormSec').scrollIntoView({behavior:'smooth'}),60)};
window.delSalary=id=>{const s=state.salaries.find(x=>x.id===id);if(!s||!confirm(`Delete "${payName(s)}"? Its income also comes off Recurring expenses.`))return;state.salaries=state.salaries.filter(x=>x.id!==id);if(payEditing===id){payEditing=null;$('pyFormSec').hidden=true}save()};
$('pyDel').onclick=()=>payEditing&&delSalary(payEditing);
$('pyCancel').onclick=()=>{$('pyFormSec').hidden=true;payEditing=null;paySel=null;renderPay()};
$('pyForm').addEventListener('input',renderPayResult);$('pyForm').addEventListener('change',renderPayResult);
$('pyForm').onsubmit=e=>{e.preventDefault();const s=payForm();if(!s.state){alert('Pick your state.');return}
  const dup=s.who&&s.who!=='both'&&state.salaries.find(x=>x.who===s.who&&x.id!==s.id);if(dup&&!confirm(`${whoName(s.who)} already has a salary (${payName(dup)}). Add another one anyway?`))return;
  if(payEditing)state.salaries=state.salaries.map(x=>x.id===payEditing?s:x);else state.salaries.push(s);openSalary(s.id);save()};
// ---------- credit cards ----------
const utilBar=u=>`<span class="bar"><i class="${u>=.5?'hi':u>=.3?'mid':''}" style="width:${Math.min(100,u*100)}%"></i></span>${pct(u)}`;
const ord=n=>n?n+(['th','st','nd','rd'][(n%100-20)%10]||['th','st','nd','rd'][n%100]||'th'):'—';
function renderCards(){
  const cs=state.cards,bal=cs.reduce((s,c)=>s+(+c.balance||0),0),lim=cs.reduce((s,c)=>s+(+c.limit||0),0),mins=cs.reduce((s,c)=>s+(+c.min||0),0),
    int=cs.reduce((s,c)=>s+(+c.balance||0)*cardRate(c)/1200,0);
  const withLim=cs.filter(c=>+c.limit>0),worst=withLim.sort((a,b)=>b.balance/b.limit-a.balance/a.limit)[0];
  $('cardTiles').innerHTML=tile('Total balance',money(bal),bal?'exp':'',`${cs.length} card${cs.length===1?'':'s'}`)+tile('Total limit',lim?money(lim):'—','',lim?money(lim-bal)+' available':'add limits to see this')
    +tile('Overall utilization',lim?pct(bal/lim):'—',lim&&bal/lim>=.3?'exp':'inc','under 30% is the usual target')+tile('Minimums due',money(mins),'','each month')+tile('Interest per month',money(int),int?'exp':'','at today’s balances');
  $('cardLede').innerHTML=cs.length?`You owe <b>${money(bal)}</b> across ${cs.length} card${cs.length===1?'':'s'}${lim?`, using <b>${pct(bal/lim)}</b> of your total limit`:''}. That costs about <b>${money(int)}</b> in interest this month.${worst&&worst.balance/worst.limit>=.3?` <b>${esc(worst.name)}</b> is the most maxed out at ${pct(worst.balance/worst.limit)}.`:''} Cards feed straight into the Debt paydown plan.`
    :'Keep every credit card here with its balance, limit, rate and due dates. They feed straight into the Debt paydown plan.';
  $('cardCount').textContent=cs.length||'';
  $('cList').innerHTML=cs.slice().sort((a,b)=>b.balance-a.balance).map(c=>{const u=+c.limit>0?c.balance/c.limit:null,i=c.balance*c.apr/1200,
      promo=cardIntro(c),T=c.transfer;
    return `<tr><td><b>${esc(c.name)}</b>${c.last4?` <span class="sub2">••${esc(c.last4)}</span>`:''}${T?` <span class="pill">Transfer</span><div class="sub2" style="white-space:normal;max-width:190px">${transferText(T)}</div>`:''}${c.note?`<div class="sub2">${esc(c.note)}</div>`:''}${+c.min<=i&&c.balance>0&&!promo?'<div class="exp sub2" style="color:var(--exp)">⚠ minimum does not cover interest</div>':''}</td>
    <td class="num">${money(+c.balance)}</td><td class="num">${+c.limit?money(+c.limit):'—'}</td><td>${u==null?'<span class="sub2">no limit set</span>':utilBar(u)}</td>
    <td class="num">${(+c.apr).toFixed(2)}%${promo?`<div class="sub2">${promo.apr.toFixed(2)}% intro<br>until ${nice(promo.end)}</div>`:''}</td><td class="num">${money(+c.min)}</td>
    <td>${c.dueDay?ord(+c.dueDay):'—'}${c.dueDay?`<div class="sub2">next ${nextDue(+c.dueDay).toLocaleDateString(undefined,{month:'short',day:'numeric'})}</div>`:''}${c.statementDay?`<div class="sub2">closes ${ord(+c.statementDay)}</div>`:''}</td>
    <td class="num">${money(c.balance*cardRate(c)/1200)}</td>
    <td><button class="link" onclick="editCard('${c.id}')">Edit</button><button class="link" onclick="delCard('${c.id}')">Delete</button></td></tr>`}).join('')
    +(cs.length>1?`<tr class="total"><th>Total</th><th class="num">${money(bal)}</th><th class="num">${lim?money(lim):''}</th><th>${lim?pct(bal/lim):''}</th><th></th><th class="num">${money(mins)}</th><th></th><th class="num">${money(int)}</th><th></th></tr>`:'');
  $('cEmpty').hidden=cs.length>0;
}
const cardFields={cName:'name',cLast4:'last4',cBal:'balance',cLimit:'limit',cApr:'apr',cMin:'min',cDue:'dueDay',cStmt:'statementDay',cPromo:'promoApr',cPromoEnd:'promoEnd',cNote:'note'};
function resetCardForm(){editingCard=null;$('cForm').reset();$('cSave').textContent='Add card';$('cFormTitle').textContent='Add a card';$('cCancel').hidden=true;$('cPromoEnd').setCustomValidity('')}
const transferText=T=>`${money(T.amount)} moved from ${esc(T.fromName)} on ${nice(T.date)} + ${money(T.fee)} fee`;
window.editCard=id=>{const c=state.cards.find(x=>x.id===id);editingCard=id;Object.entries(cardFields).forEach(([f,k])=>$(f).value=c[k]??'');introFromEnd();$('cPromoEnd').setCustomValidity('');
  $('cSave').textContent='Save changes';$('cFormTitle').textContent='Edit card';$('cCancel').hidden=false;if(location.hash!=='#cards')location.hash='#cards';setTimeout(()=>$('cForm').scrollIntoView({behavior:'smooth'}),60)};
window.delCard=id=>{const c=state.cards.find(x=>x.id===id);if(confirm(`Delete "${c.name}"?`)){
  const T=c.transfer,src=T&&state.cards.find(x=>x.id===T.from);if(src&&confirm(`Also put the ${money(T.amount)} transfer back on "${src.name}"? Choose Cancel to leave that card as it is.`))state.cards=state.cards.map(x=>x===src?{...x,balance:r2((+x.balance||0)+T.amount)}:x);
  state.cards=state.cards.filter(x=>x.id!==id);if(editingCard===id)resetCardForm();save()}};
// Intro period: type the months left or the end date, and the other one fills in
function introFromEnd(){const v=$('cPromoEnd').value;if(!v){$('cPromoMo').value='';return}const e=pd(v),t=todayD();let k=0;while(k<600&&addMonths(t,k+1)<=e)k++;$('cPromoMo').value=e>t?k:0}
$('cPromoMo').oninput=e=>{const k=parseInt(e.target.value);$('cPromoEnd').value=k>0?fd(addMonths(todayD(),k)):'';$('cPromoEnd').setCustomValidity('')};
$('cPromoEnd').oninput=()=>{introFromEnd();$('cPromoEnd').setCustomValidity('')};$('cPromo').oninput=()=>$('cPromoEnd').setCustomValidity('');
$('cSave').onclick=()=>$('cPromoEnd').setCustomValidity(($('cPromo').value==='')===($('cPromoEnd').value==='')?'':'Fill in both the intro APR and when it ends, or leave both empty.');
$('cForm').onsubmit=e=>{e.preventDefault();const n=v=>v===''?'':r2(parseFloat(v)),day=v=>v===''?'':Math.min(31,Math.max(1,parseInt(v)));
  const last4=$('cLast4').value.replace(/\D/g,'').slice(-4);
  const c={id:editingCard||newId('c'),name:$('cName').value.trim(),last4,balance:n($('cBal').value),limit:n($('cLimit').value),apr:n($('cApr').value),min:n($('cMin').value),
    dueDay:day($('cDue').value),statementDay:day($('cStmt').value),promoApr:n($('cPromo').value),promoEnd:$('cPromoEnd').value,note:$('cNote').value.trim()};
  if(editingCard)state.cards=state.cards.map(x=>x.id===editingCard?{...x,...c}:x);else state.cards.push(c);
  resetCardForm();save()};
$('cCancel').onclick=resetCardForm;

// ---------- debt paydown ----------
$('dMethod').innerHTML=Object.entries(DebtPlan.STRATEGIES).map(([k,s])=>`<option value="${k}">${s.label}</option>`).join('');
$('dMethod').onchange=e=>{state.debtMethod=e.target.value;save()};
window.useMethod=m=>{state.debtMethod=m;save()};
function renderDebts(){
  const method=curMethod(),extra=+state.debtExtra||0,{debts,P}=plans(),cur=P[method],S=DebtPlan.STRATEGIES;
  $('dMethod').value=method;if(document.activeElement!==$('dExtra'))$('dExtra').value=extra||'';
  const nameOf=id=>esc((debts.find(d=>d.id===id)||{}).name);
  $('dCount').textContent=debts.length||'';
  $('dList').innerHTML=debts.map(d=>`<tr><td><b>${esc(d.name)}</b></td><td>${d.kind==='Card'?'<span class="pill gold">Card</span>':`<span class="pill">${d.kind}</span>`}</td><td class="num">${money(d.balance)}</td>
    <td class="num">${d.apr.toFixed(2)}%${d.promoApr!=null?`<div class="sub2">${d.promoApr.toFixed(2)}% intro until ${nice(d.promoEnd)}</div>`:''}</td><td class="num">${money(d.min)}</td><td class="num">${d.limit?pct(d.balance/d.limit):'—'}</td><td class="num">${d.min?Math.round(d.balance/d.min):'—'}</td>
    <td>${d.kind==='Card'?`<button class="link" onclick="editCard('${d.id}')">Edit card</button>`:d.asset?`<button class="link" onclick="openAsset('${d.asset}')">Edit in profile</button>`:`<button class="link" onclick="editDebt('${d.id}')">Edit</button><button class="link" onclick="delDebt('${d.id}')">Delete</button>`}</td></tr>`).join('')
    +(debts.length>1?`<tr class="total"><th>Total</th><th></th><th class="num">${money(debts.reduce((s,d)=>s+d.balance,0))}</th><th></th><th class="num">${money(debts.reduce((s,d)=>s+d.min,0))}</th><th></th><th></th><th></th></tr>`:'');
  $('dEmpty').hidden=debts.length>0;
  ['dPlanCard','dSchedCard','dConsCard'].forEach(id=>$(id).hidden=!debts.length);if(!debts.length)$('dIntroCard').hidden=true;
  const total=debts.reduce((s,d)=>s+d.balance,0),mins=debts.reduce((s,d)=>s+d.min,0),net=recurringTotals().net;
  $('dExtraHint').innerHTML=`Your monthly debt payment: <b>${money(mins+extra)}</b> (${money(mins)} in minimums${extra?` + ${money(extra)} extra`:''}).`+(net>0?` Your recurring monthly net is ${money(net)}, a rough ceiling for the extra amount. Savings marked Do not touch are never counted.`:'');
  if(!debts.length){$('dstats').innerHTML=tile('Total debt',money(0));$('debtLede').innerHTML='Add your credit cards and any loans, then pick a strategy to see when you will be debt-free.';return}
  $('dstats').innerHTML=tile('Total debt',money(total),'exp',`${debts.length} debts`)+tile('Monthly payment',money(cur.budget),'','minimums + extra')
    +tile('Debt-free',cur.finished?mName(cur.monthsToPayoff):'Never','inc',cur.finished?`${cur.monthsToPayoff} months`:'payments too low')+tile('Total interest',cur.finished?money(cur.totalInterest):'—','exp',S[method].label);
  const fin=Object.keys(S).filter(k=>P[k].finished),best=fin.sort((a,b)=>P[a].totalInterest-P[b].totalInterest||P[a].monthsToPayoff-P[b].monthsToPayoff)[0];
  $('debtLede').innerHTML=cur.finished?`Paying <b>${money(cur.budget)}</b> a month with the <b>${S[method].label.toLowerCase()}</b> plan, you are debt-free in <b>${mName(cur.monthsToPayoff)}</b> and pay <b>${money(cur.totalInterest)}</b> in interest.`
    +(best&&best!==method&&P[best].totalInterest<cur.totalInterest-0.005?` ${S[best].label} would save ${money(cur.totalInterest-P[best].totalInterest)}.`:best===method?' That is the cheapest of the strategies.':'')
    :'At these payments your debt is not shrinking. Raise the extra amount or a minimum payment.';
  $('dWarn').hidden=cur.finished;if(!cur.finished)$('dWarn').textContent='At these payments the debt is not shrinking (the payments do not cover the interest). Raise the extra amount or a minimum payment.';
  $('dCmp').innerHTML=[...Object.keys(S),'minimum'].map(k=>{const p=P[k],s=S[k]||{label:'Minimums only',blurb:'No extra, nothing rolls over'};
    return `<tr class="${k===method?'sel':''}"><td>${s.label}${k===best&&fin.length>1?'<span class="tag">least interest</span>':''}<div class="sub2">${s.blurb}</div></td><td>${k==='minimum'?'—':nameOf(p.order[0])}</td><td>${p.finished?mName(p.monthsToPayoff):'Never'}</td><td class="num">${p.finished?p.monthsToPayoff:'—'}</td><td class="num">${p.finished?money(p.totalInterest):'—'}</td>
      <td class="num inc">${k!=='minimum'&&p.finished&&P.minimum.finished?money(P.minimum.totalInterest-p.totalInterest):'—'}</td><td>${k==='minimum'||k===method?'':`<button class="link" onclick="useMethod('${k}')">Use</button>`}</td></tr>`}).join('');
  $('dOrderLbl').textContent=`(${S[method].label.toLowerCase()})`;
  $('dOrder').innerHTML=cur.order.map((id,i)=>{const d=debts.find(x=>x.id===id);return `<li><b>${esc(d.name)}</b> ${money(d.balance)} at ${d.promoApr!=null?`${d.promoApr.toFixed(2)}% until ${nice(d.promoEnd)}, then ${d.apr.toFixed(2)}%`:d.apr.toFixed(2)+'%'}<div class="sub2">${i===0?'<span class="tag">focus now</span> ':''}${cur.paidOff[id]?'paid off '+mName(cur.paidOff[id])+' (month '+cur.paidOff[id]+')':'not paid off'}
    ${method==='custom'?`<button class="link mv" ${i?'':'disabled'} onclick="moveDebt('${id}',-1)" aria-label="Move up">↑</button><button class="link mv" ${i<cur.order.length-1?'':'disabled'} onclick="moveDebt('${id}',1)" aria-label="Move down">↓</button>`:''}</div></li>`}).join('')
    +(method==='avalanche'&&debts.some(d=>d.promoApr!=null)?'<p class="hint">Avalanche rechecks the rates every month: a card on a low intro rate waits its turn, then moves up when the intro period ends.</p>':'')
    +(method==='custom'?'':'<p class="hint">Pick “My order” to set your own order.</p>');
  $('dchart').innerHTML=debtChart(P,method);
  $('dLegend').innerHTML=debtLegend(P,method);
  const fin2=Object.keys(S).filter(k=>P[k].finished),same=fin2.length>1&&fin2.every(k=>P[k].monthsToPayoff===P[fin2[0]].monthsToPayoff&&Math.abs(P[k].totalInterest-P[fin2[0]].totalInterest)<1);
  $('dSame').hidden=!same;if(same)$('dSame').textContent=extra?'With these debts every strategy happens to pick the same order, so the lines sit on top of each other.':'The lines sit almost on top of each other because there is no extra money to focus. Add an extra amount above to see them split apart.';
  $('dSchedLbl').textContent=`${S[method].label}${cur.finished?'':' · first 120 months'}`;
  // one column per debt, in payoff order; the cell(s) getting extra money are highlighted
  const cols=cur.order,introEnds=id=>{const d=debts.find(x=>x.id===id);return d.promoApr!=null&&d.promoMonths>0?d.promoMonths:null};
  $('dSchedHead').innerHTML=`<tr><th>Month</th>${cols.map((id,i)=>`<th class="num"><span class="sub2">#${i+1}</span> ${nameOf(id)}</th>`).join('')}<th class="num">Total paid</th><th class="num">Interest</th><th class="num">Debt left</th></tr>`;
  $('dSched').innerHTML=cur.months.slice(0,cur.finished?undefined:120).map(r=>`<tr><td>${mName(r.m)}</td>${cols.map(id=>{const x=r.rows[id];if(!x)return '<td class="num sub2">—</td>';
      const hot=method!=='minimum'&&x.extra>0.004;return `<td class="num${hot?' tgt':''}" title="${nameOf(id)}: interest ${money(x.interest)}, left ${money(x.balance)}">${money(x.payment)}${hot?`<div class="sub2">+${money(x.extra)} extra</div>`:''}${r.done.includes(id)?'<div class="paid">✓ paid off</div>':''}${introEnds(id)===r.m-1?`<div class="sub2 exp">intro over, now ${debts.find(d=>d.id===id).apr.toFixed(2)}%</div>`:''}</td>`}).join('')}
    <td class="num">${money(r.paid)}</td><td class="num exp">${money(r.interest)}</td><td class="num">${money(r.balance)}</td></tr>`).join('')
    +(cur.finished?`<tr class="total"><th>Total</th>${cols.map(()=>'<th></th>').join('')}<th class="num">${money(cur.totalPaid)}</th><th class="num">${money(cur.totalInterest)}</th><th></th></tr>`:'');
  // focus line + zero-extra warning
  const m1=cur.months[0],hot=m1?cur.order.filter(id=>m1.rows[id]&&m1.rows[id].extra>0.004):[];
  $('dZero').hidden=extra>0;if(!extra)$('dZero').innerHTML=`Your extra is <b>$0</b>, so each debt only gets its minimum and the plans look almost the same. They only start to differ when the first debt is paid off and its payment rolls over. Put an amount in <b>Extra per month</b> to see the focus.`;
  $('dFocus').hidden=!hot.length;if(hot.length)$('dFocus').innerHTML=`This month: <b>${money(hot.reduce((s,id)=>s+m1.rows[id].extra,0))}</b> extra goes to <b>${hot.map(nameOf).join('</b>, then <b>')}</b> (${S[method].label.toLowerCase()}). Everything else gets its minimum.`;
  renderIntro(debts,cur);renderConsol(debts,P,method);
}
window.moveDebt=(id,dir)=>{const {debts,P}=plans();const o=P.custom.order.slice(),i=o.indexOf(id),j=i+dir;if(j<0||j>=o.length)return;[o[i],o[j]]=[o[j],o[i]];
  state.debtOrder=o.concat(state.debtOrder.filter(x=>!o.includes(x)));save()};
function renderConsol(debts,P,method){
  const c=state.consol,ids=c.ids.filter(id=>debts.some(d=>d.id===id));
  $('xPick').innerHTML='<span class="hint" style="width:100%">Debts to move:</span>'+debts.map(d=>`<label><input type="checkbox" value="${d.id}" ${ids.includes(d.id)?'checked':''} onchange="toggleConsol(this)"> ${esc(d.name)} <span class="sub2">${money(d.balance)} at ${d.apr}%</span></label>`).join('');
  [['xFee','fee'],['xIntro','introApr'],['xMonths','introMonths'],['xApr','apr']].forEach(([f,k])=>{if(document.activeElement!==$(f))$(f).value=c[k]});
  const cur=P[method];
  if(!ids.length){$('xResult').innerHTML='<p class="muted">Tick at least one debt above to compare.</p>';return}
  const x=DebtPlan.consolidate(debts,ids,c),best=Object.keys(DebtPlan.STRATEGIES).map(k=>DebtPlan.plan(x.debts,+state.debtExtra||0,k)).filter(p=>p.finished).sort((a,b)=>a.totalInterest-b.totalInterest)[0];
  if(!best||!cur.finished){$('xResult').innerHTML='<p class="warn">With these numbers the debt never gets paid off. Check the rates and amounts.</p>';return}
  const costNew=r2(best.totalInterest+x.fee),diff=r2(cur.totalInterest-costNew);
  $('xResult').innerHTML=`<div class="scroll"><table><thead><tr><th></th><th>Debt-free</th><th class="num">Months</th><th class="num">Interest</th><th class="num">Fee</th><th class="num">Total cost</th></tr></thead><tbody>
    <tr><td>Your plan now (${DebtPlan.STRATEGIES[method].label.toLowerCase()})</td><td>${mName(cur.monthsToPayoff)}</td><td class="num">${cur.monthsToPayoff}</td><td class="num">${money(cur.totalInterest)}</td><td class="num">—</td><td class="num">${money(cur.totalInterest)}</td></tr>
    <tr><td>Move ${ids.length} debt${ids.length>1?'s':''} (${money(x.principal)}) to one new balance of ${money(x.newDebt.balance)}</td><td>${mName(best.monthsToPayoff)}</td><td class="num">${best.monthsToPayoff}</td><td class="num">${money(best.totalInterest)}</td><td class="num">${money(x.fee)}</td><td class="num">${money(costNew)}</td></tr></tbody></table></div>
    <p class="${diff>0?'inc':'exp'}" style="font-weight:600">${diff>0?`Moving them would save about ${money(diff)}${best.monthsToPayoff<cur.monthsToPayoff?` and finish ${cur.monthsToPayoff-best.monthsToPayoff} month${cur.monthsToPayoff-best.monthsToPayoff>1?'s':''} sooner`:''}, if you keep paying ${money(cur.budget)} a month and do not add new charges.`:`Moving them would cost about ${money(-diff)} more than your current plan.`}</p>
    ${+c.introMonths>0&&best.paidOff.__new>+c.introMonths?`<p class="hint">The new balance is not paid off before the ${c.introMonths}-month intro rate ends, so part of it is charged ${c.apr}%.</p>`:''}`;
}
window.toggleConsol=el=>{const s=new Set(state.consol.ids);el.checked?s.add(el.value):s.delete(el.value);state.consol.ids=[...s];save()};
[['xFee','fee'],['xIntro','introApr'],['xMonths','introMonths'],['xApr','apr']].forEach(([f,k])=>$(f).onchange=e=>{state.consol[k]=Math.max(0,parseFloat(e.target.value)||0);save()});
// Lines of total debt left over time for every strategy. The chosen plan is drawn first, thick, and the
// others on top of it with their own dash pattern, so lines that overlap (same result) still show.
let dHidden=new Set();
const DCOLS={snowball:'#0e8f5e',avalanche:'#c53030',cashflow:'#2563eb',utilization:'#7c3aed',custom:'#d97706',minimum:'#8b949c'};
const DDASH={snowball:'',avalanche:'10 5',cashflow:'3 4',utilization:'14 4 3 4',custom:'6 3',minimum:'5 4'};
window.toggleLine=k=>{dHidden.has(k)?dHidden.delete(k):dHidden.add(k);renderDebts()};
function debtChart(P,method){
  const W=900,Hh=270,L=60,R=12,T=12,B=30,iw=W-L-R,ih=Hh-T-B;
  const keys=[...Object.keys(DebtPlan.STRATEGIES),'minimum'],show=keys.filter(k=>!dHidden.has(k)||k===method);
  const n=Math.min(Math.max(6,...show.map(k=>P[k].months.length)),360);
  const f=P[method].months[0],start=f?f.balance+f.paid-f.interest:0;
  const pts=p=>[start,...p.months.slice(0,n).map(r=>r.balance)];
  const mx=Math.max(start,...show.map(k=>Math.max(...pts(P[k]))))||1,x=k=>L+k/n*iw,y=v=>T+ih-v/mx*ih;
  const short=v=>'$'+(v>=1e3?(v/1e3).toFixed(v>=1e4?0:1)+'k':Math.round(v));
  let s=`<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="Debt left over time for each strategy" style="stroke:none">`;
  for(let g=0;g<=4;g++){const v=mx*g/4;s+=`<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" stroke="currentColor" stroke-opacity=".1"/><text x="${L-8}" y="${y(v)+4}" text-anchor="end" font-size="11" fill="currentColor" fill-opacity=".6">${short(v)}</text>`}
  const every=Math.ceil(n/8);for(let k=0;k<=n;k+=every)s+=`<text x="${x(k)}" y="${Hh-B+16}" text-anchor="${k+every>n&&k>0?'end':'middle'}" font-size="11" fill="currentColor" fill-opacity=".6">${monthAt(k).toLocaleDateString(undefined,{month:'short'})} '${String(monthAt(k).getFullYear()).slice(2)}</text>`;
  const line=(k,w,dash,op)=>`<polyline points="${pts(P[k]).map((v,i)=>x(i)+','+y(v)).join(' ')}" fill="none" stroke="${DCOLS[k]}" stroke-width="${w}" stroke-opacity="${op}" stroke-linejoin="round"${dash?` stroke-dasharray="${dash}"`:''}><title>${k==='minimum'?'Minimums only':DebtPlan.STRATEGIES[k].label}</title></polyline>`;
  s+=line(method,5,'',.9);
  show.filter(k=>k!==method).forEach(k=>s+=line(k,2.2,DDASH[k]||'4 3',1));
  // payoff points
  show.forEach(k=>{const p=P[k];if(p.finished&&p.monthsToPayoff<=n)s+=`<circle cx="${x(p.monthsToPayoff)}" cy="${y(0)}" r="${k===method?5:3.5}" fill="${DCOLS[k]}"><title>${k==='minimum'?'Minimums only':DebtPlan.STRATEGIES[k].label}: debt-free ${mName(p.monthsToPayoff)}</title></circle>`});
  return s+'</svg>'}
function debtLegend(P,method){
  return [...Object.keys(DebtPlan.STRATEGIES),'minimum'].map(k=>{const p=P[k],lbl=k==='minimum'?'Minimums only':DebtPlan.STRATEGIES[k].label,off=dHidden.has(k)&&k!==method;
    return `<button type="button" class="lg${k===method?' sel':''}${off?' off':''}" onclick="toggleLine('${k}')" title="${k===method?'Your plan (always shown)':off?'Show this line':'Hide this line'}"><svg width="26" height="10"><line x1="1" x2="25" y1="5" y2="5" stroke="${DCOLS[k]}" stroke-width="${k===method?4:2.5}"${k!==method&&DDASH[k]?` stroke-dasharray="${DDASH[k]}"`:''}/></svg><b>${lbl}</b><span>${p.finished?mName(p.monthsToPayoff)+' · '+money0(p.totalInterest)+' interest':'never paid off'}</span></button>`}).join('')}
function resetDebtForm(){editingDebt=null;$('dForm').reset();$('dSave').textContent='Add debt';$('dFormTitle').textContent='Add another debt (not a credit card, home or vehicle)';$('dCancel').hidden=true}
window.editDebt=id=>{const d=state.debts.find(x=>x.id===id);editingDebt=id;$('dName').value=d.name;$('dBal').value=d.balance;$('dApr').value=d.apr;$('dMin').value=d.min;
  $('dSave').textContent='Save changes';$('dFormTitle').textContent='Edit debt';$('dCancel').hidden=false;$('dForm').scrollIntoView({behavior:'smooth'})};
window.delDebt=id=>{const d=state.debts.find(x=>x.id===id);if(confirm(`Delete "${d.name}"?`)){state.debts=state.debts.filter(x=>x.id!==id);if(editingDebt===id)resetDebtForm();save()}};
$('dForm').onsubmit=e=>{e.preventDefault();
  const d={id:editingDebt||newId('d'),name:$('dName').value.trim(),balance:r2(parseFloat($('dBal').value)),apr:r2(parseFloat($('dApr').value)),min:r2(parseFloat($('dMin').value))};
  if(editingDebt)state.debts=state.debts.map(x=>x.id===editingDebt?d:x);else state.debts.push(d);
  resetDebtForm();save()};
$('dCancel').onclick=resetDebtForm;
$('dExtra').onchange=e=>{state.debtExtra=Math.max(0,parseFloat(e.target.value)||0);save()};

// ---------- loan calculator (math in loan.js) ----------
const LN_DEF={solve:'payment',type:'vehicle',name:'',price:35000,down:5000,loan:30000,apr:6.5,term:5,unit:'years',pay:'',start:'',extra:'',tax:'',ins:'',pmi:'',hoa:''};
const LN_FIELDS={lnSolve:'solve',lnType:'type',lnName:'name',lnPrice:'price',lnDown:'down',lnLoan:'loan',lnApr:'apr',lnTerm:'term',lnUnit:'unit',lnPay:'pay',lnStart:'start',lnExtra:'extra',lnTax:'tax',lnIns:'ins',lnPmi:'pmi',lnHoa:'hoa'};
let lnLast=null;
function lnInputs(){const c={...LN_DEF,...(state.loanCalc||{})};if(!c.start){const t=monthAt(1);c.start=`${t.getFullYear()}-${String(t.getMonth()+1).padStart(2,'0')}`}return c}
function calcLoan(c){const num=v=>v===''||v==null?NaN:+v,apr=num(c.apr)||0,months=c.unit==='months'?Math.round(num(c.term)):Math.round(num(c.term)*12);
  const price=num(c.price),down=num(c.down)||0;let loan=c.type==='other'||!(price>0)?num(c.loan):r2(price-down),pay=num(c.pay),n=months,err='';
  if(c.solve==='payment'){if(!(loan>0)||!(n>0))err='Enter the price (or loan amount) and the loan length.';else pay=Loan.r2(Loan.payment(loan,apr,n))}
  else if(c.solve==='term'){if(!(loan>0)||!(pay>0))err='Enter the price (or loan amount) and the monthly payment.';else{n=Loan.termMonths(loan,apr,pay);if(!isFinite(n))err=`A ${money(pay)} payment does not even cover the first month's interest (${money(loan*apr/1200)}). Raise the payment.`}}
  else{if(!(pay>0)||!(n>0))err='Enter the monthly payment you can afford and the loan length.';else loan=Loan.r2(Loan.amount(pay,apr,n))}
  if(err)return{err,loan,pay,n};
  const isHome=c.type==='home',homePrice=c.solve==='amount'?loan+down:price;
  const base=Loan.schedule({loan,apr,payment:pay,term:n,price:isHome?homePrice:0,pmiRate:isHome?num(c.pmi)||0:0});
  const withX=num(c.extra)>0?Loan.schedule({loan,apr,payment:pay,extra:num(c.extra),price:isHome?homePrice:0,pmiRate:isHome?num(c.pmi)||0:0}):null;
  const esc_=isHome?r2((num(c.tax)||0)/12+(num(c.ins)||0)/12+(num(c.hoa)||0)):0;
  return{loan,pay,n,apr,base,sched:withX||base,withX,escrow:esc_,isHome,homePrice,down}}
const lnMonth=(c,m)=>{const[y,mo]=c.start.split('-').map(Number);return new Date(y,mo-1+m-1,1)};
function renderLoan(){
  const c=lnInputs();Object.entries(LN_FIELDS).forEach(([id,k])=>{if(document.activeElement!==$(id))$(id).value=c[k]??''});
  const R=calcLoan(c);lnLast={c,R};
  const isHome=c.type==='home',auto=c.type!=='other'&&c.solve!=='amount'&&+c.price>0;
  document.querySelectorAll('[data-home]').forEach(el=>el.hidden=!isHome);
  document.querySelectorAll('#lnForm [data-f]').forEach(el=>{const f=el.dataset.f,solved=(f==='payment'&&c.solve==='payment')||(f==='term'&&c.solve==='term')||(f==='loan'&&(c.solve==='amount'||auto));
    el.classList.toggle('solved',solved);el.querySelectorAll('input').forEach(i=>i.readOnly=solved);if(f==='price'||f==='down')el.hidden=c.type==='other'});
  if(R.loan>0&&(c.solve==='amount'||auto))$('lnLoan').value=R.loan;if(c.solve==='payment'&&R.pay>0)$('lnPay').value=R.pay;
  if(c.solve==='term'&&isFinite(R.n)&&R.n>0){$('lnTerm').value=c.unit==='months'?R.n:Math.round(R.n/12*100)/100}
  $('lnHint').textContent=c.solve==='amount'?'Shaded box is worked out for you from the payment, rate and length.':'Shaded boxes are worked out for you.';
  $('lnWarn').hidden=!R.err;if(R.err){$('lnWarn').textContent=R.err;$('lnTiles').innerHTML='';$('lnLede').textContent='Enter a loan to see the payment, total interest and full schedule.';['lnChartSec','lnSchedSec'].forEach(id=>$(id).hidden=true);return}
  ['lnChartSec','lnSchedSec'].forEach(id=>$(id).hidden=false);
  const S=R.sched,B=R.base,end=lnMonth(c,S.months),firstPmi=S.rows.find(r=>r.pmi)?S.rows[0].pmi:0,total=r2(R.pay+(+c.extra||0)+R.escrow+firstPmi);
  $('lnTiles').innerHTML=tile(R.withX?'Payment + extra':'Monthly payment',money(R.pay+(+c.extra||0)),'',R.withX?`${money(R.pay)} required + ${money(+c.extra)} extra`:'principal + interest')
    +(isHome?tile('Total each month',money(total),'',`with taxes, insurance${firstPmi?', PMI':''}${+c.hoa?', HOA':''}`):'')
    +tile('Loan amount',money(R.loan),'',c.solve==='amount'&&+c.down?`price up to ${money(R.loan+R.down)} with your down payment`:`${(R.apr).toFixed(2)}% APR`)
    +tile('Total interest',money(S.totalInterest),'exp',R.withX?`saves ${money(B.totalInterest-S.totalInterest)}`:`${money(S.totalInterest+R.loan)} paid in all`)
    +tile('Paid off',end.toLocaleDateString(undefined,{month:'short',year:'numeric'}),'inc',R.withX?`${B.months-S.months} months sooner (${S.months} payments)`:`${S.months} payments`);
  const what=c.name||({vehicle:'this vehicle',home:'this home',other:'this loan'})[c.type];
  $('lnLede').innerHTML=`Borrowing <b>${money(R.loan)}</b> for ${what} at <b>${R.apr}%</b> costs <b>${money(R.pay)}</b> a month for ${B.months} months, and <b>${money(B.totalInterest)}</b> in interest.`
    +(R.withX?` Adding ${money(+c.extra)} a month pays it off <b>${B.months-S.months} months sooner</b> and saves <b>${money(B.totalInterest-S.totalInterest)}</b>.`:'')
    +(firstPmi?` PMI of ${money(firstPmi)} a month stops after ${S.rows.filter(r=>r.pmi).length} payments, once you owe 80% of the price.`:'');
  // yearly groups (by 12-payment years)
  const yrs=[];S.rows.forEach(r=>{const y=Math.floor((r.m-1)/12);(yrs[y]=yrs[y]||{y:y+1,rows:[],p:0,i:0,pmi:0}).rows.push(r);yrs[y].p+=r.principal;yrs[y].i+=r.interest;yrs[y].pmi+=r.pmi});
  const hasPmi=S.totalPmi>0;$('lnPmiHead').hidden=!hasPmi;
  $('lnSchedLbl').textContent=`${S.months} payments${R.withX?' with extra':''}`;
  $('lnSched').innerHTML=yrs.map(Y=>{const last=Y.rows[Y.rows.length-1],d0=lnMonth(c,Y.rows[0].m),d1=lnMonth(c,last.m);
    return `<tr class="mrow" onclick="this.classList.toggle('open');this.nextElementSibling.hidden=!this.nextElementSibling.hidden"><td>Year ${Y.y} <span class="sub2">${d0.toLocaleDateString(undefined,{month:'short',year:'numeric'})} – ${d1.toLocaleDateString(undefined,{month:'short',year:'numeric'})}</span></td><td class="num">${money(Y.p+Y.i)}</td><td class="num">${money(Y.p)}</td><td class="num exp">${money(Y.i)}</td>${hasPmi?`<td class="num">${money(Y.pmi)}</td>`:''}<td class="num">${money(last.balance)}</td></tr>
    <tr class="detail" hidden><td colspan="${hasPmi?6:5}"><table>${Y.rows.map(r=>`<tr><td>${lnMonth(c,r.m).toLocaleDateString(undefined,{month:'short',year:'numeric'})} <span class="sub2">#${r.m}</span></td><td class="num">${money(r.paid)}</td><td class="num">${money(r.principal)}</td><td class="num exp">${money(r.interest)}</td>${hasPmi?`<td class="num">${money(r.pmi)}</td>`:''}<td class="num">${money(r.balance)}</td></tr>`).join('')}</table></td></tr>`}).join('')
    +`<tr class="total"><th>Total</th><th class="num">${money(S.totalInterest+S.totalPrincipal)}</th><th class="num">${money(S.totalPrincipal)}</th><th class="num">${money(S.totalInterest)}</th>${hasPmi?`<th class="num">${money(S.totalPmi)}</th>`:''}<th></th></tr>`;
  // chart: stacked principal (mint) + interest (charcoal) per year, balance line
  const W=900,H=260,L=60,T=24,Bm=30,iw=W-L-12,ih=H-T-Bm,mx=Math.max(...yrs.map(Y=>Y.p+Y.i),1),bw=iw/yrs.length,cs=getComputedStyle(document.documentElement);
  const cm=cs.getPropertyValue('--mint-2').trim(),ci=cs.getPropertyValue('--ink').trim(),cb=cs.getPropertyValue('--exp').trim(),sh=v=>'$'+(v>=1e3?(v/1e3).toFixed(v>=1e4?0:1)+'k':Math.round(v));
  let g=`<svg viewBox="0 0 ${W} ${H}" style="stroke:none" role="img" aria-label="Principal and interest by year">`;
  [0,.5,1].forEach(f=>g+=`<line x1="${L}" x2="${W-12}" y1="${T+ih-f*ih}" y2="${T+ih-f*ih}" stroke="currentColor" stroke-opacity=".1"/><text x="${L-6}" y="${T+ih-f*ih+4}" font-size="11" text-anchor="end" fill="currentColor" fill-opacity=".6">${sh(mx*f)}</text>`);
  const every=Math.ceil(yrs.length/15);
  yrs.forEach((Y,k)=>{const hp=Y.p/mx*ih,hi=Y.i/mx*ih,x=L+bw*k+bw*.15,w=bw*.7;g+=`<rect x="${x}" y="${T+ih-hp}" width="${w}" height="${hp}" fill="${cm}"><title>Year ${Y.y} principal ${money(Y.p)}</title></rect><rect x="${x}" y="${T+ih-hp-hi}" width="${w}" height="${hi}" fill="${ci}"><title>Year ${Y.y} interest ${money(Y.i)}</title></rect>`;
    if(k%every===0)g+=`<text x="${L+bw*k+bw/2}" y="${H-10}" font-size="11" text-anchor="middle" fill="currentColor" fill-opacity=".6">${Y.y}</text>`});
  const bl=yrs.map((Y,k)=>`${L+bw*k+bw/2},${T+ih-(Y.rows[Y.rows.length-1].balance/R.loan)*ih}`).join(' ');
  g+=`<polyline points="${L},${T} ${bl}" fill="none" stroke="${cb}" stroke-width="2" stroke-dasharray="5 4"/>`;
  g+=`<g font-size="12" fill="currentColor"><rect x="${L}" y="4" width="10" height="10" fill="${cm}"/><text x="${L+14}" y="13">Principal</text><rect x="${L+90}" y="4" width="10" height="10" fill="${ci}"/><text x="${L+104}" y="13">Interest</text><line x1="${L+180}" x2="${L+198}" y1="9" y2="9" stroke="${cb}" stroke-width="2" stroke-dasharray="5 4"/><text x="${L+203}" y="13">Balance left (share of loan)</text><text x="${W-12}" y="${H-10}" text-anchor="end" fill-opacity=".6">year</text></g>`;
  $('lnChart').innerHTML=g+'</svg>';
}
Object.entries(LN_FIELDS).forEach(([id,k])=>{$(id).addEventListener(id==='lnSolve'||id==='lnType'||id==='lnUnit'||id==='lnStart'?'change':'input',e=>{
  const c={...lnInputs()},v=e.target.value;
  if(k==='unit'&&c.term!==''&&c.unit!==v)c.term=v==='months'?Math.round(+c.term*12):Math.round(+c.term/12*100)/100;
  c[k]=v;if(k==='loan')c.price='';state.loanCalc=c;clearTimeout(window.__lnT);
  if(k==='solve'||k==='type'||k==='unit')save();else{renderLoan();window.__lnT=setTimeout(()=>writeCloud(),800)}})});
$('lnToDebt').onclick=()=>{const L=lnLast;if(!L||L.R.err)return;const nm=L.c.name||({vehicle:'Vehicle loan',home:'Mortgage',other:'Loan'})[L.c.type];
  state.debts.push({id:newId('d'),name:nm,balance:L.R.loan,apr:+L.R.apr,min:L.R.pay});save();$('lnMsg').innerHTML=`Added “${esc(nm)}” to <a href="#debts">Debt paydown</a> with a ${money(L.R.pay)} minimum.`};
$('lnToBill').onclick=()=>{const L=lnLast;if(!L||L.R.err)return;const nm=L.c.name||({vehicle:'Car payment',home:'Mortgage payment',other:'Loan payment'})[L.c.type];
  const S=L.R.sched,firstPmi=S.rows[0]&&S.rows[0].pmi||0,amtv=r2(L.R.pay+(+L.c.extra||0)+L.R.escrow+firstPmi),endD=lnMonth(L.c,S.months);
  state.items.push({id:newId(''),type:'expense',name:nm,amount:amtv,category:L.c.type==='home'?'Housing':L.c.type==='vehicle'?'Car payment':'Debt payments',who:'both',freq:'monthly',date:L.c.start+'-01',end:fd(endD),note:`${L.R.apr}% loan, ${S.months} payments`});
  save();$('lnMsg').innerHTML=`Added a ${money(amtv)} monthly “${esc(nm)}” to <a href="#recurring">Recurring expenses</a> until ${nice(fd(endD))}. Change the day of the month there if it is not the 1st.`};
$('lnToAsset').onclick=()=>{const L=lnLast;if(!L||L.R.err)return;const c=L.c,R=L.R,isHome=c.type==='home';
  const a={id:newId('a'),kind:c.type,name:c.name||({vehicle:'My vehicle',home:'My home',other:'My loan'})[c.type],value:+c.price>0?+c.price:'',price:+c.price>0?+c.price:'',bought:'',who:'both',note:'',
    tax:isHome?c.tax:'',ins:isHome?c.ins:'',pmi:isHome&&+c.pmi?r2(R.loan*c.pmi/100/12):'',hoa:isHome?c.hoa:'',hasLoan:true,escrow:isHome&&(+c.tax>0||+c.ins>0),showBill:true,showDebt:true,
    loan:{mode:'original',lender:'',balance:'',payment:R.pay,next:'',amount:R.loan,term:R.n,unit:'months',first:c.start+'-01',apr:R.apr,extra:c.extra}};
  state.assets.push(a);save();openAsset(a.id)};
$('lnCsv').onclick=()=>{const L=lnLast;if(!L||L.R.err)return;download(`amortization-${fd(new Date())}.csv`,['Payment #,Month,Paid,Principal,Interest,PMI,Balance',...L.R.sched.rows.map(r=>[r.m,fd(lnMonth(L.c,r.m)).slice(0,7),r.paid,r.principal,r.interest,r.pmi,r.balance].join(','))].join('\n'),'text/csv')};


// ---------- home & vehicles (math in assets.js) ----------
// Each profile: {id,kind home|vehicle|other,name,value,price,bought,who,note,hasLoan,loan{mode current|original,lender,balance,payment,next,amount,term,unit,first,apr,extra},
//   escrow,tax,ins,pmi,hoa,showBill,showDebt}. Its payment and loan show up on Recurring expenses and Debt paydown without being copied there.
const A_FIELDS={aKind:'kind',aName:'name',aValue:'value',aPrice:'price',aBought:'bought',aWho:'who',aNote:'note',aTax:'tax',aIns:'ins',aPmi:'pmi',aHoa:'hoa',aAcct:'acct'};
const AL_FIELDS={aMode:'mode',aLender:'lender',aBal:'balance',aPay:'payment',aNext:'next',aOrig:'amount',aTerm:'term',aUnit:'unit',aFirst:'first',aApr:'apr',aExtra:'extra'};
const A_CHECKS={aHasLoan:'hasLoan',aEscrow:'escrow',aBill:'showBill',aDebt:'showDebt'};
let aEditing=null;
const ago=d=>d.toLocaleDateString(undefined,{month:'short',year:'numeric'});
function renderAssets(){
  const rows=state.assets.map(a=>({a,S:assetStatus(a)})),ok=S=>S&&!S.err&&!S.paidOff;
  const val=rows.reduce((s,{a})=>s+(+a.value||0),0),owed=rows.reduce((s,{S})=>s+(ok(S)?S.bal:0),0),mo=rows.reduce((s,{S})=>s+(ok(S)?S.monthly:0),0)+rows.reduce((s,{a})=>s+(a.kind==='home'?+a.hoa||0:0),0);
  const last=rows.filter(({S})=>ok(S)).sort((x,y)=>y.S.end-x.S.end)[0];
  $('aTiles').innerHTML=tile('Worth about',val?money0(val):'—','',`${rows.length} item${rows.length===1?'':'s'}`)+tile('Still owed',money(owed),owed?'exp':'',owed?rows.filter(({S})=>ok(S)).length+' loans':'no loans')
    +tile('Equity',val?money0(val-owed):'—','inc',val?pct(Math.max(0,val-owed)/val)+' of the value':'add values to see this')+tile('Monthly payments',money(mo),'','on Recurring expenses')
    +tile('All paid off',last?ago(last.S.end):owed?'—':'Now','inc',last?esc(last.a.name):'');
  $('aLede').innerHTML=rows.length?`You own ${['home','vehicle','other'].map(k=>[k,rows.filter(({a})=>(a.kind||'other')===k).length]).filter(x=>x[1]).map(([k,c])=>c+' '+(k==='other'?'other item':k)+(c>1?'s':'')).join(' and ')}${val?` worth about <b>${money0(val)}</b>`:''}${owed?` and owe <b>${money(owed)}</b> on them, paying <b>${money(mo)}</b> a month`:''}.`
    +(last?` The last loan is paid off in <b>${ago(last.S.end)}</b>.`:'')+' Loan payments show up on Recurring expenses and in Debt paydown automatically.'
    :'Add your house and vehicles here. Put in the loan details and each profile shows the payoff date, what is left, and the interest still to pay. The payment lands on Recurring expenses and in Debt paydown by itself.';
  $('aCount').textContent=rows.length||'';
  $('aList').innerHTML=rows.map(({a,S})=>{const eq=+a.value?(+a.value)-(ok(S)?S.bal:0):null;
    return `<tr class="${a.id===openAssetId?'sel':''}"><td><b>${esc(a.name)}</b> <span class="pill">${AKIND[a.kind]||'Other'}</span>${a.note?`<div class="sub2">${esc(a.note)}</div>`:''}</td>
    <td class="num">${+a.value?money0(+a.value):'—'}</td><td class="num">${!a.hasLoan?'<span class="sub2">no loan</span>':S.err?'<span class="exp">check loan</span>':S.paidOff?'<span class="inc">paid off</span>':money(S.bal)}</td>
    <td>${eq==null?'—':`${money0(eq)}<div class="sub2"><span class="bar"><i style="width:${Math.max(0,Math.min(100,eq/a.value*100))}%"></i></span>${pct(Math.max(0,eq)/a.value)}</div>`}</td>
    <td class="num">${ok(S)?money(S.monthly):'—'}${ok(S)?`<div class="sub2">next ${S.next.toLocaleDateString(undefined,{month:'short',day:'numeric'})}</div>`:''}</td><td>${ok(S)?ago(S.end)+`<div class="sub2">${S.months} payments left</div>`:'—'}</td>
    <td><button class="link" onclick="openAsset('${a.id}')">Open</button><button class="link" onclick="delAsset('${a.id}')">Delete</button></td></tr>`}).join('');
  $('aEmpty').hidden=rows.length>0;
  renderProfile()}
function renderProfile(){const a=state.assets.find(x=>x.id===openAssetId);$('aProfile').hidden=!a;if(!a)return;
  const S=assetStatus(a),eq=+a.value?(+a.value)-(S&&!S.err&&!S.paidOff?S.bal:0):null;
  $('aPName').textContent=a.name;$('aPSub').textContent=[AKIND[a.kind],a.loan&&a.loan.lender,a.bought?'bought '+nice(a.bought):'',a.who?whoName(a.who):''].filter(Boolean).join(' · ');
  $('aPSchedWrap').hidden=true;$('aPLinks').innerHTML='';
  if(!a.hasLoan){$('aPTiles').innerHTML=tile('Worth about',+a.value?money0(+a.value):'—')+tile('Equity',eq==null?'—':money0(eq),'inc','no loan');$('aPLede').innerHTML=`No loan on ${esc(a.name)}. Tick “It has a loan” below to add one.`;return}
  if(S.err){$('aPTiles').innerHTML='';$('aPLede').innerHTML=`<span class="warn">${esc(S.err)}</span>`;return}
  if(S.paidOff){$('aPTiles').innerHTML=tile('Paid off',ago(S.payoffDate),'inc')+tile('Equity',eq==null?'—':money0(eq),'inc');$('aPLede').innerHTML=`The ${loanWord(a)} on ${esc(a.name)} is paid off. It no longer shows on Recurring expenses or Debt paydown.`;return}
  const X=S.withX;
  $('aPTiles').innerHTML=tile('Paid off',ago(S.end),'inc',X?`${S.monthsSaved} months sooner with your extra`:`${S.months} payments left`)
    +tile('Balance left',money(S.bal),'exp',S.made?`after ${S.made} payment${S.made>1?'s':''}${S.original?' made':' since you entered it'}`:`before the ${nice(fd(S.next))} payment`)
    +tile('Interest left',money(S.interestLeft),'exp',X?`saves ${money(S.savedByExtra)}`:`${money(S.interestLeft+S.bal)} still to pay`)
    +tile('Monthly',money(S.monthly),'',[`${money(S.pay)} loan`,S.extra?money(S.extra)+' extra':'',S.escrowMo?money(S.escrowMo)+' escrow':'',S.pmiMonths?money(S.pmi)+' PMI':''].filter(Boolean).join(' + '))
    +tile('Equity',eq==null?'—':money0(eq),'inc',eq==null?'add a value to see this':pct(Math.max(0,eq)/a.value)+' of the value');
  $('aPLede').innerHTML=`You owe <b>${money(S.bal)}</b> at <b>${S.apr}%</b>. Paying ${money(S.pay+S.extra)} a month, the last payment is <b>${nice(fd(S.end))}</b> and you will pay <b>${money(S.interestLeft)}</b> more in interest.`
    +(X?` Your ${money(S.extra)} extra a month pays it off ${S.monthsSaved} months sooner and saves ${money(S.savedByExtra)}.`:'')
    +(S.original&&S.made?` So far you have paid ${money(S.paidInterest)} in interest over ${S.made} payments.`:'')
    +(S.pmiMonths&&S.pmiMonths<S.months?` PMI stops after ${nice(fd(S.pmiEnd))}, once you owe 80% of the ${+a.price?'purchase price':'value'}.`:'');
  const links=[];if(a.showBill!==false)links.push(`<a href="#recurring">Recurring expenses</a> shows “${esc(a.name)}${a.kind==='home'?' mortgage':' payment'}”, ${money(S.monthly)} monthly on the ${ord(S.next.getDate())}, until ${nice(fd(S.end))}`);
  if(a.showDebt!==false)links.push(`<a href="#debts">Debt paydown</a> includes the ${money(S.bal)} balance`);
  $('aPLinks').innerHTML=links.length?links.join('. ')+'.':'Not linked to Recurring expenses or Debt paydown (see the boxes below).';
  $('aPSchedWrap').hidden=false;
  const yrs=[];S.sched.rows.forEach(r=>{const y=S.dateOf(r.m).getFullYear();let Y=yrs[yrs.length-1];if(!Y||Y.y!==y)yrs.push(Y={y,rows:[],p:0,i:0});Y.rows.push(r);Y.p+=r.principal;Y.i+=r.interest});
  $('aSched').innerHTML=yrs.map(Y=>{const l=Y.rows[Y.rows.length-1];return `<tr class="mrow" onclick="this.classList.toggle('open');this.nextElementSibling.hidden=!this.nextElementSibling.hidden"><td>${Y.y} <span class="sub2">${Y.rows.length} payment${Y.rows.length>1?'s':''}</span></td><td class="num">${money(Y.p+Y.i)}</td><td class="num">${money(Y.p)}</td><td class="num exp">${money(Y.i)}</td><td class="num">${money(l.balance)}</td></tr>
    <tr class="detail" hidden><td colspan="5"><table>${Y.rows.map(r=>`<tr><td>${nice(fd(S.dateOf(r.m)))}</td><td class="num">${money(r.paid)}</td><td class="num">${money(r.principal)}</td><td class="num exp">${money(r.interest)}</td><td class="num">${money(r.balance)}</td></tr>`).join('')}</table></td></tr>`}).join('')
    +`<tr class="total"><th>Total</th><th class="num">${money(S.sched.totalInterest+S.sched.totalPrincipal)}</th><th class="num">${money(S.sched.totalPrincipal)}</th><th class="num">${money(S.sched.totalInterest)}</th><th></th></tr>`}
function syncAssetForm(){const kind=$('aKind').value,loan=$('aHasLoan').checked,mode=$('aMode').value;
  document.querySelectorAll('#aForm [data-akind]').forEach(el=>el.hidden=el.dataset.akind!==kind);
  $('aLoanBox').hidden=!loan;document.querySelectorAll('#aForm [data-mode]').forEach(el=>el.hidden=el.dataset.mode!==mode);
  $('aEscrowBox').hidden=kind!=='home'||!$('aEscrow').checked;
  $('aBal').required=$('aNext').required=loan&&mode==='current';$('aPay').required=loan&&mode==='current';$('aOrig').required=$('aTerm').required=$('aFirst').required=loan&&mode==='original';
  $('aPay').placeholder=mode==='original'?'blank = work it out':'';
  $('aName').placeholder=kind==='home'?'e.g. Our house':kind==='vehicle'?'e.g. 2021 F-150':'e.g. Boat';
  $('aModeHint').textContent=mode==='original'?'Payments dated before today are counted as made at the regular payment. If you have paid extra in the past, use “Current balance” instead.':'Use the balance and next payment date from your latest statement. Each month after that, the payment (plus any extra) is taken off automatically.'}
function resetAssetForm(){aEditing=null;$('aForm').reset();whoOptions($('aWho'));setAcct($('aAcct'),'');$('aWho').value='both';$('aHasLoan').checked=true;$('aBill').checked=true;$('aDebt').checked=true;$('aEscrow').checked=true;
  $('aFormTitle').textContent='Add a home or vehicle';$('aSave').textContent='Add';$('aDel').hidden=true;syncAssetForm()}
function fillAssetForm(a){whoOptions($('aWho'));acctOptions($('aAcct'));Object.entries(A_FIELDS).forEach(([f,k])=>$(f).value=a[k]??'');$('aWho').value=a.who||'both';
  Object.entries(AL_FIELDS).forEach(([f,k])=>$(f).value=(a.loan||{})[k]??'');if(!$('aMode').value)$('aMode').value='current';if(!$('aUnit').value)$('aUnit').value='years';
  Object.entries(A_CHECKS).forEach(([f,k])=>$(f).checked=k==='hasLoan'||k==='escrow'?!!a[k]:a[k]!==false);syncAssetForm()}
window.openAsset=id=>{const a=state.assets.find(x=>x.id===id);if(!a)return;openAssetId=id;aEditing=id;fillAssetForm(a);
  $('aFormSec').hidden=false;$('aFormTitle').textContent='Edit details';$('aSave').textContent='Save changes';$('aDel').hidden=false;renderAssets();
  if(location.hash!=='#assets')location.hash='#assets';setTimeout(()=>$('aProfile').scrollIntoView({behavior:'smooth'}),60)};
window.delAsset=id=>{const a=state.assets.find(x=>x.id===id);if(!a||!confirm(`Delete "${a.name}"? Its payment also comes off Recurring expenses and Debt paydown.`))return;
  state.assets=state.assets.filter(x=>x.id!==id);const did='asset:'+id;state.debtOrder=state.debtOrder.filter(x=>x!==did);state.consol.ids=state.consol.ids.filter(x=>x!==did);
  if(openAssetId===id){openAssetId=null;$('aFormSec').hidden=true}save()};
$('aAdd').onclick=()=>{openAssetId=null;resetAssetForm();$('aFormSec').hidden=false;renderAssets();$('aFormSec').scrollIntoView({behavior:'smooth'});$('aName').focus()};
$('aCancel').onclick=()=>{$('aFormSec').hidden=true;if(!aEditing)openAssetId=null;aEditing=null;renderAssets()};
$('aDel').onclick=()=>aEditing&&delAsset(aEditing);
['aKind','aHasLoan','aMode','aEscrow'].forEach(id=>$(id).addEventListener('change',syncAssetForm));
$('aForm').onsubmit=e=>{e.preventDefault();const n=v=>v===''?'':r2(parseFloat(v));
  const a={id:aEditing||newId('a'),kind:$('aKind').value,name:$('aName').value.trim(),value:n($('aValue').value),price:n($('aPrice').value),bought:$('aBought').value,who:$('aWho').value,acct:$('aAcct').value,note:$('aNote').value.trim(),
    tax:n($('aTax').value),ins:n($('aIns').value),pmi:n($('aPmi').value),hoa:n($('aHoa').value),
    loan:{mode:$('aMode').value,lender:$('aLender').value.trim(),balance:n($('aBal').value),payment:n($('aPay').value),next:$('aNext').value,amount:n($('aOrig').value),term:$('aTerm').value===''?'':+$('aTerm').value,unit:$('aUnit').value,first:$('aFirst').value,apr:n($('aApr').value),extra:n($('aExtra').value)}};
  Object.entries(A_CHECKS).forEach(([f,k])=>a[k]=$(f).checked);
  if(a.kind!=='home'){a.tax=a.ins=a.pmi=a.hoa='';a.escrow=false}
  const S=assetStatus(a);if(S&&S.err){$('aHint').innerHTML=`<span class="warn">${esc(S.err)}</span>`;return}$('aHint').textContent='';
  if(aEditing)state.assets=state.assets.map(x=>x.id===aEditing?a:x);else state.assets.push(a);
  openAsset(a.id);save()};

// ---------- import / export ----------
function download(name,text,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
const q=v=>`"${String(v??'').replace(/"/g,'""')}"`;
$('exportBtn').onclick=()=>download(`budget-backup-${fd(new Date())}.json`,JSON.stringify(state,null,2),'application/json');
$('csvBtn').onclick=()=>download(`budget-items-${fd(new Date())}.csv`,['Type,Name,Amount,Category,Frequency,Start,End,Note,Canceled,Earlier amounts',...allItems().map(i=>[i.type,i.name,rateOn(i,todayD()).amount,i.category,FREQ[i.freq],i.date,i.end,i.note,i.canceled||'',i.was?priceSteps(i).map(s=>`${s.amount} from ${s.from||i.date}`).join('; '):''].map(q).join(','))].join('\n'),'text/csv');
$('csvDebtBtn').onclick=()=>download(`budget-debts-${fd(new Date())}.csv`,['Kind,Name,Last 4,Balance,Limit,APR %,Minimum,Due day,Statement day,Promo APR %,Promo ends,Note',
  ...state.cards.map(c=>['Card',c.name,c.last4,c.balance,c.limit,c.apr,c.min,c.dueDay,c.statementDay,c.promoApr,c.promoEnd,c.note].map(q).join(',')),
  ...state.debts.map(d=>['Loan / other',d.name,'',d.balance,'',d.apr,d.min,'','','','',''].map(q).join(',')),
  ...allDebts().filter(d=>d.asset).map(d=>[d.kind,d.name,'',d.balance,'',d.apr,d.min,'','','','',''].map(q).join(','))].join('\n'),'text/csv');
$('importFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;try{const d=JSON.parse(await f.text());if(!Array.isArray(d.items))throw 0;
  const keep=['salaries','accounts','cards','debts','assets','debtExtra','debtMethod','debtOrder','consol','paid','checks','nwSnaps','invest','retire','scenarios'].filter(k=>!(k in d));
  if(confirm(`Replace your current ${state.items.length} items with ${d.items.length} items from this backup?`+(keep.includes('cards')?' Your cards and debts stay as they are.':` This also replaces your cards (${(d.cards||[]).length}) and other debts (${(d.debts||[]).length}).`))){
    const next=normalize(d);keep.forEach(k=>next[k]=state[k]);state=next;save()}}catch(_){alert('That file is not a budget backup.')}e.target.value=''};

// ---------- saving to your private online account (Supabase; only you can read or change your row) ----------
// Shared household: invited people (household_members) read and write the owner's row; row-level security enforces it.
let user=null,owner=null,isOwner=true,members=[],base=null,baseAt=null,saveTimer=null,saving=Promise.resolve(),dirty=false;
function setStatus(html,warn){$('fileBar').innerHTML=html;$('fileBar').className='status'+(warn?' warn':'')}
function writeCloud(){dirty=true;setStatus('Saving…');clearTimeout(saveTimer);saveTimer=setTimeout(flush,600)}
const clone=o=>JSON.parse(JSON.stringify(o));
// Three-way merge for when someone else in the household saved since we loaded: keep their changes, apply ours on top.
// Lists of things with ids (items, cards, debts, homes, people) merge item by item; anything else, our change wins.
function merge3(b,m,t){const out={...t},J=JSON.stringify,isList=a=>Array.isArray(a)&&a.every(x=>x&&typeof x==='object'&&x.id!=null);
  new Set([...Object.keys(m),...Object.keys(b)]).forEach(k=>{const bv=b[k],mv=m[k],tv=t[k];if(J(mv)===J(bv))return;
    if(isList(mv)&&isList(bv||[])&&isList(tv||[])){const bm=new Map((bv||[]).map(x=>[x.id,x])),mm=new Set(mv.map(x=>x.id));
      const res=(tv||[]).filter(x=>!(bm.has(x.id)&&!mm.has(x.id)));const at=new Map(res.map((x,i)=>[x.id,i]));
      mv.forEach(x=>{const old=bm.get(x.id);if(old&&J(old)===J(x))return;if(at.has(x.id))res[at.get(x.id)]=x;else{at.set(x.id,res.length);res.push(x)}});out[k]=res}
    else out[k]=mv});
  return out}
function flush(){if(!user)return saving;dirty=false;let merged=false;
  saving=saving.catch(()=>{}).then(async()=>{let out=clone(state);
    const{data:cur,error:e1}=await sb.from('budgets').select('data,updated_at').eq('user_id',owner).maybeSingle();if(e1)throw e1;
    if(cur&&baseAt&&cur.updated_at!==baseAt){out=merge3(base||{},out,cur.data||{});state=normalize(out);merged=true;render();renderPeople()}
    const now=new Date().toISOString();const{error}=await sb.from('budgets').upsert({user_id:owner,data:out,updated_at:now});if(error)throw error;
    base=clone(out);baseAt=now});
  return saving.then(()=>{if(!dirty)setStatus((merged?'Merged with changes from your household · ':'')+`Saved · ${new Date().toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})}`)},
    e=>{dirty=true;setStatus(`Could not save (${esc(e.message)}). Your changes are still on this page. <button class="primary" onclick="retrySave()">Try again</button>`,true)})}
window.retrySave=()=>flush();
window.addEventListener('beforeunload',e=>{if(dirty){flush();e.preventDefault();e.returnValue=''}});
// Pick up changes made by someone else in the household when you come back to the tab, and every minute while it is open
async function refreshIfChanged(){if(!user||dirty||document.visibilityState!=='visible')return;
  const{data}=await sb.from('budgets').select('data,updated_at').eq('user_id',owner).maybeSingle();
  if(data&&data.updated_at!==baseAt&&!dirty){state=normalize(data.data);base=clone(data.data);baseAt=data.updated_at;render();renderPeople();setStatus('Updated with the latest changes from your household')}}
document.addEventListener('visibilitychange',refreshIfChanged);setInterval(refreshIfChanged,60000);
async function loadHousehold(){const{data,error}=await sb.from('household_members').select('member_id,owner_id,email,owner_email,invited_at');
  if(error)throw error;members=data||[];const mine=members.find(m=>m.member_id===user.id);owner=mine?mine.owner_id:user.id;isOwner=!mine;renderHousehold()}
async function loadCloud(){setStatus('Loading your budget…');
  let data,error;try{await loadHousehold();({data,error}=await sb.from('budgets').select('data,updated_at').eq('user_id',owner).maybeSingle())}catch(e){error=e}
  if(error){setStatus(`Could not load your budget (${esc(error.message)}). <button class="primary" onclick="location.reload()">Reload</button>`,true);return false}
  state=normalize(data?data.data:null);base=data?clone(data.data):null;baseAt=data?data.updated_at:null;
  resetForm();resetAcctForm();if(typeof snapNetWorth==="function"&&snapNetWorth())writeCloud();render();renderPeople();
  setStatus(state.items.length||state.cards.length?'Loaded · saves automatically to your account':'Welcome! Add items under Recurring expenses, or restore a file under Import / export.',!state.items.length&&!state.cards.length);
  return true}
// ---------- who can use this budget (Settings) ----------
function renderHousehold(){const you=' <span class="pill gold">you</span>',d=s=>s?new Date(s).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'}):'';
  const ownerEmail=isOwner?user.email:(members[0]&&members[0].owner_email)||'Owner';
  $('hhList').innerHTML=`<tr><td>${esc(ownerEmail)}${isOwner?you:''}</td><td>Owner</td><td></td><td></td></tr>`
    +members.map(m=>`<tr><td>${esc(m.email)}${m.member_id===user.id?you:''}</td><td>Can view and edit</td><td>${d(m.invited_at)}</td><td>${isOwner?`<button class="link" onclick="hhLink('${m.member_id}')">New link</button><button class="link" onclick="hhRemove('${m.member_id}')">Remove</button>`:''}</td></tr>`).join('');
  $('hhCount').textContent=members.length+1;
  $('inviteForm').hidden=!isOwner;
  $('hhLede').textContent=isOwner?'People you invite share this whole budget with you: bills, cards, debts and home and vehicle profiles. They sign in with their own email and password. Removing someone deletes their login; your data stays.'
    :'You share this budget with the owner. Only the owner can invite or remove people.'}
async function callUsers(body){const{data,error}=await sb.functions.invoke('manage-users',{body:{...body,origin:location.origin}});
  if(error){let msg=error.message;try{msg=(await error.context.json()).error||msg}catch(_){}throw new Error(msg)}return data}
function showLink(link,why){$('invLinkBox').hidden=!link;if(!link)return;$('invLink').value=link;$('invLinkWhy').innerHTML=why}
$('invCopy').onclick=async()=>{try{await navigator.clipboard.writeText($('invLink').value);$('invCopy').textContent='Copied'}catch(_){$('invLink').select()}setTimeout(()=>$('invCopy').textContent='Copy link',1500)};
$('inviteForm').onsubmit=async e=>{e.preventDefault();const email=$('invEmail').value.trim();$('invBtn').disabled=true;$('invMsg').textContent='Sending…';showLink(null);
  try{const r=await callUsers({action:'invite',email});$('invEmail').value='';
    if(r.emailed){$('invMsg').innerHTML=`Invite sent to <b>${esc(email)}</b>. The email has a link to choose a password.`}
    else{$('invMsg').innerHTML=`<b>${esc(email)}</b> can now use this budget, but the invite email could not be sent${r.emailError?` (${esc(r.emailError)})`:''}.`;
      showLink(r.link,'Send them this one-time link yourself, by text or email. It opens the app and asks them to choose a password. Do not open it yourself, because it would sign you in as them.')}
    await loadHousehold()}catch(err){$('invMsg').innerHTML=`<span class="err">${esc(err.message)}</span>`}
  $('invBtn').disabled=false};
window.hhLink=async id=>{const m=members.find(x=>x.member_id===id);$('invMsg').textContent='Making a new link…';
  try{const r=await callUsers({action:'link',member_id:id});$('invMsg').textContent='';showLink(r.link,`A fresh one-time link for <b>${esc(m.email)}</b>. Send it to them; it lets them sign in and choose a new password. Do not open it yourself.`)}catch(err){$('invMsg').innerHTML=`<span class="err">${esc(err.message)}</span>`}};
window.hhRemove=async id=>{const m=members.find(x=>x.member_id===id);if(!confirm(`Remove ${m.email}? They will no longer be able to sign in. Your budget stays as it is.`))return;
  try{await callUsers({action:'remove',member_id:id});$('invMsg').textContent=`Removed ${m.email}.`;showLink(null);await loadHousehold()}catch(err){$('invMsg').innerHTML=`<span class="err">${esc(err.message)}</span>`}};
function show(v){$('authView').hidden=v!=='auth'&&v!=='setpw';$('appView').hidden=v!=='app';$('loginForm').hidden=v==='setpw';$('setPwForm').hidden=v!=='setpw'}
async function enter(session){user=session.user;const nm=user.email.split('@')[0];$('whoami').textContent=user.email;$('setEmail').textContent=user.email;$('avatar').textContent=nm.charAt(0).toUpperCase();show('app');route();await loadCloud()}
// Invite and password-reset links land here signed in; they choose a password before going in
let pendingSession=null;
function askPassword(session){pendingSession=session;$('setPwTitle').textContent=URLF.type==='recovery'?'Choose a new password':'Welcome! Choose a password';$('setPwFor').textContent='For '+session.user.email;show('setpw')}
$('setPwForm').onsubmit=async e=>{e.preventDefault();$('spErr').textContent='';if($('sp1').value!==$('sp2').value){$('spErr').textContent='The two passwords do not match.';return}
  $('spBtn').disabled=true;const{error}=await sb.auth.updateUser({password:$('sp1').value});$('spBtn').disabled=false;if(error){$('spErr').textContent=error.message;return}
  $('setPwForm').reset();history.replaceState(null,'',location.pathname);await enter(pendingSession);setStatus('Your password is saved. Use it next time you sign in.')};
$('forgotBtn').onclick=async()=>{const email=$('lEmail').value.trim();if(!email){$('lErr').textContent='Type your email above first.';return}
  const{error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:location.origin+'/?welcome=1'});
  $('lErr').textContent=error?error.message:'If that email has an account, a link to choose a new password is on its way.'};
$('loginForm').onsubmit=async e=>{e.preventDefault();$('lErr').textContent='';$('lBtn').disabled=true;
  const{data,error}=await sb.auth.signInWithPassword({email:$('lEmail').value.trim(),password:$('lPw').value});
  $('lBtn').disabled=false;if(error){$('lErr').textContent=error.message==='Invalid login credentials'?'That email and password do not match.':error.message;return}
  $('lPw').value='';await enter(data.session)};
async function signOut(){if(dirty)await flush();await sb.auth.signOut();user=null;owner=null;members=[];base=baseAt=null;state=blank();show('auth')}
$('outBtn').onclick=signOut;$('outBtn2').onclick=signOut;
$('pwForm').onsubmit=async e=>{e.preventDefault();$('pwErr').textContent='';if($('pw1').value!==$('pw2').value){$('pwErr').textContent='The two passwords do not match.';return}
  const{error}=await sb.auth.updateUser({password:$('pw1').value});if(error){$('pwErr').textContent=error.message;return}
  $('pwForm').reset();setStatus('Your new password is saved. Use it next time you sign in.')};
async function start(){resetForm();const{data:{session}}=await sb.auth.getSession();
  if(session&&(URLF.welcome||URLF.type==='invite'||URLF.type==='recovery'))return askPassword(session);
  if(session)return enter(session);show('auth');
  if(URLF.err||URLF.welcome){$('lErr').textContent='That link has expired or was already used. Ask for a new one, or use "Forgot your password?".';history.replaceState(null,'',location.pathname)}}
window.addEventListener("DOMContentLoaded",start);  // after every page script (bills.js etc.) has loaded
