// Small SVG line + bar chart shared by Net worth, What-if scenarios and the retirement forecast.
// o = {labels:[string], series:[{name,color,vals,width?,dash?}], bars?:[{name,color,vals}], aria}
function lineChart(o){
  const W=900,Hh=290,L=70,R=14,T=12,B=50,iw=W-L-R,ih=Hh-T-B,n=o.labels.length,bars=o.bars||[];
  const v=[0,...o.series.flatMap(s=>s.vals),...bars.flatMap(b=>b.vals)].filter(x=>x!=null&&isFinite(x));
  let mx=Math.max(...v),mn=Math.min(...v);if(mx===mn)mx=mn+1;
  // round the axis to a nice step (1, 2 or 5 x 10^n) so zero and round numbers get gridlines
  const raw=(mx-mn)/4,mag=Math.pow(10,Math.floor(Math.log10(raw))),step=[1,2,5,10].map(f=>f*mag).find(x=>x>=raw);mn=Math.floor(mn/step)*step;mx=Math.ceil(mx/step)*step;const ticks=Math.round((mx-mn)/step);
  const y=x=>T+ih-(x-mn)/(mx-mn)*ih,bw=iw/Math.max(1,n),cx=k=>L+bw*k+bw/2,bwid=Math.max(2,Math.min(26,bw*.7/Math.max(1,bars.length)));
  const short=x=>{const a=Math.abs(x);return(x<0?'-':'')+'$'+(a>=1e6?(a/1e6).toFixed(a>=1e7?0:1)+'M':a>=1e3?(a/1e3).toFixed(a>=1e4?0:1)+'k':Math.round(a))};
  const esc_=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  let s=`<svg viewBox="0 0 ${W} ${Hh}" role="img" aria-label="${esc_(o.aria||'Chart')}" style="stroke:none">`;
  for(let g=0;g<=ticks;g++){const t=mn+step*g;s+=`<line x1="${L}" x2="${W-R}" y1="${y(t)}" y2="${y(t)}" stroke="currentColor" stroke-opacity=".1"/><text x="${L-8}" y="${y(t)+4}" text-anchor="end" font-size="11" fill="currentColor" fill-opacity=".6">${short(t)}</text>`}
  if(mn<0)s+=`<line x1="${L}" x2="${W-R}" y1="${y(0)}" y2="${y(0)}" stroke="currentColor" stroke-opacity=".45"/>`;
  const every=Math.ceil(n/12);
  o.labels.forEach((l,k)=>{if(k%every===0||k===n-1&&n<=12)s+=`<text x="${cx(k)}" y="${Hh-B+16}" text-anchor="middle" font-size="11" fill="currentColor" fill-opacity=".6">${esc_(l)}</text>`});
  bars.forEach((b,j)=>b.vals.forEach((x,k)=>{if(x==null)return;const x0=cx(k)-bwid*bars.length/2+bwid*j;
    s+=`<rect x="${x0}" y="${Math.min(y(x),y(0))}" width="${bwid-1}" height="${Math.abs(y(0)-y(x))}" fill="${b.color}" rx="2"><title>${esc_(o.labels[k])} ${esc_(b.name)} ${money(x)}</title></rect>`}));
  o.series.forEach(se=>{const pts=se.vals.map((x,k)=>x==null?null:[cx(k),y(x)]).filter(Boolean);if(!pts.length)return;
    s+=`<polyline points="${pts.map(p=>p.join(',')).join(' ')}" fill="none" stroke="${se.color}" stroke-width="${se.width||2.5}" stroke-linejoin="round"${se.dash?` stroke-dasharray="${se.dash}"`:''}/>`;
    if(n<=40)se.vals.forEach((x,k)=>{if(x!=null)s+=`<circle cx="${cx(k)}" cy="${y(x)}" r="3.2" fill="${se.color}"><title>${esc_(o.labels[k])} ${esc_(se.name)} ${money(x)}</title></circle>`});
    else se.vals.forEach((x,k)=>{if(x!=null)s+=`<rect x="${cx(k)-bw/2}" y="${y(x)-6}" width="${bw}" height="12" fill="transparent"><title>${esc_(o.labels[k])} ${esc_(se.name)} ${money(x)}</title></rect>`})});
  let lx=L;const ly=Hh-12;s+=`<g font-size="12" fill="currentColor">`;
  bars.forEach(b=>{s+=`<rect x="${lx}" y="${ly-9}" width="10" height="10" fill="${b.color}"/><text x="${lx+14}" y="${ly}">${esc_(b.name)}</text>`;lx+=24+b.name.length*7});
  o.series.forEach(se=>{s+=`<line x1="${lx}" x2="${lx+18}" y1="${ly-4}" y2="${ly-4}" stroke="${se.color}" stroke-width="${se.width||2.5}"${se.dash?` stroke-dasharray="${se.dash}"`:''}/><text x="${lx+23}" y="${ly}">${esc_(se.name)}</text>`;lx+=34+se.name.length*7});
  return s+'</g></svg>'}
