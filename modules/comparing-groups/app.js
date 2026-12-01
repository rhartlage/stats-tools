const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function erf(x) {
  const sign = x < 0 ? -1 : 1;
  x = Math.abs(x);
  const t = 1 / (1 + .3275911 * x);
  const y = 1 - (((((1.061405429*t - 1.453152027)*t + 1.421413741)*t - .284496736)*t + .254829592)*t)*Math.exp(-x*x);
  return sign*y;
}
const normalCdf = z => .5 * (1 + erf(z / Math.SQRT2));
function logGamma(z) {
  const c = [676.5203681218851,-1259.1392167224028,771.3234287776531,-176.6150291621406,12.507343278686905,-.13857109526572012,9.984369578019571e-6,1.5056327351493116e-7];
  if (z < .5) return Math.log(Math.PI)-Math.log(Math.sin(Math.PI*z))-logGamma(1-z);
  z -= 1; let x=.9999999999998099;
  for (let i=0;i<c.length;i++) x += c[i]/(z+i+1);
  const t=z+c.length-.5;
  return .5*Math.log(2*Math.PI)+(z+.5)*Math.log(t)-t+Math.log(x);
}
function betaCf(a,b,x) {
  const max=160, eps=3e-12, fp=1e-30; let qab=a+b,qap=a+1,qam=a-1,c=1,d=1-qab*x/qap;
  if(Math.abs(d)<fp)d=fp; d=1/d; let h=d;
  for(let m=1;m<=max;m++){let m2=2*m,aa=m*(b-m)*x/((qam+m2)*(a+m2));d=1+aa*d;if(Math.abs(d)<fp)d=fp;c=1+aa/c;if(Math.abs(c)<fp)c=fp;d=1/d;h*=d*c;aa=-(a+m)*(qab+m)*x/((a+m2)*(qap+m2));d=1+aa*d;if(Math.abs(d)<fp)d=fp;c=1+aa/c;if(Math.abs(c)<fp)c=fp;d=1/d;const del=d*c;h*=del;if(Math.abs(del-1)<eps)break;} return h;
}
function regBeta(x,a,b) {
  if(x<=0)return 0;if(x>=1)return 1;
  const bt=Math.exp(logGamma(a+b)-logGamma(a)-logGamma(b)+a*Math.log(x)+b*Math.log(1-x));
  return x<(a+1)/(a+b+2)?bt*betaCf(a,b,x)/a:1-bt*betaCf(b,a,1-x)/b;
}
function tCdf(t,df) { const x=df/(df+t*t), ib=regBeta(x,df/2,.5); return t>=0?1-.5*ib:.5*ib; }
function gammaP(a,x) {
  if(x<=0)return 0;
  if(x<a+1){let sum=1/a,del=sum,ap=a;for(let n=1;n<180;n++){ap++;del*=x/ap;sum+=del;if(Math.abs(del)<Math.abs(sum)*3e-12)break;}return sum*Math.exp(-x+a*Math.log(x)-logGamma(a));}
  let b=x+1-a,c=1/1e-30,d=1/b,h=d;for(let i=1;i<180;i++){let an=-i*(i-a);b+=2;d=an*d+b;if(Math.abs(d)<1e-30)d=1e-30;c=b+an/c;if(Math.abs(c)<1e-30)c=1e-30;d=1/d;const del=d*c;h*=del;if(Math.abs(del-1)<3e-12)break;}return 1-Math.exp(-x+a*Math.log(x)-logGamma(a))*h;
}
const chiCdf=(x,df)=>gammaP(df/2,x/2);
const fCdf=(x,d1,d2)=>regBeta((d1*x)/(d1*x+d2),d1/2,d2/2);
const p2 = c => clamp(2*Math.min(c,1-c),0,1);
function positiveQuantile(cdf,q) { let lo=0,hi=1; while(cdf(hi)<q&&hi<1e6)hi*=2; for(let i=0;i<90;i++){const mid=(lo+hi)/2;if(cdf(mid)<q)lo=mid;else hi=mid;}return (lo+hi)/2; }
const normalInv=q=>q<.5?-positiveQuantile(normalCdf,1-q):positiveQuantile(normalCdf,q);
const tInv=(q,df)=>q<.5?-positiveQuantile(x=>tCdf(x,df),1-q):positiveQuantile(x=>tCdf(x,df),q);
const chiInv=(q,df)=>positiveQuantile(x=>chiCdf(x,df),q);
const fmt = (x,d=3) => Number.isFinite(x) ? x.toFixed(d) : "—";
const pFmt = p => p < .001 ? "< .001" : p.toFixed(3);
const mode=document.querySelector("#mode"),inputs=document.querySelector("#inputs");
const schemas={
prop:[["Group A successes","a1",62],["Group A n","n1",100],["Group B successes","a2",48],["Group B n","n2",100]],
means:[["A mean","m1",74],["A SD","s1",10],["A n","n1",36],["B mean","m2",68],["B SD","s2",12],["B n","n2",32]],
paired:[["Mean difference","md",3.2],["SD of differences","sd",6.5],["Number of pairs","n",30]],
variance:[["A variance","v1",144],["A n","n1",25],["B variance","v2",81],["B n","n2",22]]
};

const maxGroups=12, maxRows=500;
const anovaExample={names:["Group A","Group B","Group C"], rows:[[12,18,14],[15,17,13],[14,20,12],[16,19,15],[13,16,11]]};
let anovaData, importVersion=0;
const escapeHtml=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function newExample(){return {names:[...anovaExample.names],rows:anovaExample.rows.map(row=>row.map(String))};}
function numberCell(raw){
  const s=String(raw??"").trim();
  if(!s) return null;
  if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s)) return NaN;
  const n=Number(s);
  return Number.isFinite(n) && Math.abs(n)<=1e100 ? n : NaN;
}
function readAnova(data){
  const names=data.names.map(n=>n.trim());
  if(names.some(n=>!n || n.length>48) || new Set(names.map(n=>n.toLowerCase())).size!==names.length)
    throw Error("Use a different, nonblank name for each group (48 characters maximum).");
  const groups=names.map(()=>[]);
  data.rows.forEach((row,i)=>names.forEach((name,j)=>{
    const n=numberCell(row[j]);
    if(Number.isNaN(n)) throw Error("Row "+(i+1)+", "+name+": enter a finite decimal number or leave the cell blank.");
    if(n!==null) groups[j].push(n);
  }));
  const short=groups.findIndex(g=>g.length<2);
  if(short>=0) throw Error(names[short]+" needs at least two observations.");
  return {names,groups};
}
function parseAnovaCsv(text){
  const records=[]; let row=[], field="", state="start";
  const endField=()=>{row.push(field);field="";state="start";};
  const endRow=()=>{endField();records.push(row);row=[];};
  text=text.replace(/^\uFEFF/,"");
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(state==="quoted"){
      if(c==='"'){
        if(text[i+1]==='"'){field+='"';i++;}else state="closed";
      }else field+=c;
    }else if(c===","){endField();}
    else if(c==="\r"||c==="\n"){if(c==="\r"&&text[i+1]==="\n")i++;endRow();}
    else if(c==='"'&&state==="start"){state="quoted";}
    else if(c==='"'||state==="closed"){throw Error("A quoted CSV field is malformed.");}
    else{field+=c;state="plain";}
  }
  if(state==="quoted")throw Error("A quoted CSV field was not closed.");
  if(row.length||field||state!=="start")endRow();
  const used=records.filter(cells=>cells.some(cell=>cell.trim()));
  const names=(used.shift()??[]).map(s=>s.trim());
  if(names.length<3||names.length>maxGroups)throw Error("Use a header row with 3 to "+maxGroups+" group columns.");
  if(used.length>maxRows)throw Error("Choose a CSV with at most "+maxRows+" data rows.");
  const rows=used.map((row,i)=>{
    if(row.length>names.length)throw Error("Data row "+(i+1)+" has more columns than the header.");
    return names.map((_,j)=>row[j]?.trim()??"");
  });
  const data={names,rows};readAnova(data);return data;
}
function renderAnovaTable(){
  const body=inputs.querySelector("tbody"), head=inputs.querySelector("thead");
  const {names,rows}=anovaData;
  head.innerHTML='<tr><th scope="col">#</th>'+names.map((name,j)=>
    '<th scope="col"><input type="text" maxlength="48" aria-label="Group '+(j+1)+' name" data-name="'+j+'" value="'+escapeHtml(name)+'"></th>').join("")+"</tr>";
  body.innerHTML=rows.map((row,i)=>'<tr><th scope="row">'+(i+1)+'</th>'+names.map((_,j)=>
    '<td><input type="text" inputmode="decimal" autocomplete="off" aria-label="Group '+(j+1)+', row '+(i+1)+'" data-row="'+i+'" data-col="'+j+'" value="'+escapeHtml(row[j]??"")+'"></td>').join("")+"</tr>").join("");
  inputs.querySelector("#anova-add-row").disabled=rows.length>=maxRows;
  inputs.querySelector("#anova-add-group").disabled=names.length>=maxGroups;
  inputs.querySelector("#anova-remove-group").disabled=names.length<=3;
}
function buildAnova(){
  inputs.className="anova-editor";
  inputs.innerHTML='<h3>Group data</h3><p class="hint" id="anova-help">Enter one group per column. Leave unused cells blank. Observations in the same row are not paired.</p>'+
    '<div class="table-wrap anova-scroll" tabindex="0" role="region" aria-label="Editable ANOVA group data" aria-describedby="anova-help"><table class="anova-data-table"><caption class="sr-only">Editable group observations</caption><thead></thead><tbody></tbody></table></div>'+
    '<div class="button-row anova-controls"><button type="button" class="secondary" id="anova-add-row">Add row</button><button type="button" class="secondary" id="anova-add-group">Add group</button><button type="button" class="secondary" id="anova-remove-group">Remove last group</button></div>'+
    '<div class="anova-import"><label for="anova-file">Import CSV</label><p class="hint" id="anova-csv-help">Use one column per group with group names in the first row. A valid CSV replaces the table. File contents stay in this browser.</p>'+
    '<input id="anova-file" type="file" accept=".csv,text/csv" aria-describedby="anova-csv-help anova-import-status"><p class="hint" id="anova-import-status" role="status"></p></div>';
  anovaData??=newExample();renderAnovaTable();
  inputs.querySelector("table").addEventListener("input",ev=>{
    const {name,row,col}=ev.target.dataset;
    if(name!==undefined)anovaData.names[+name]=ev.target.value;
    else if(row!==undefined)anovaData.rows[+row][+col]=ev.target.value;
    else return;
    run();
  });
  inputs.querySelector("#anova-add-row").onclick=()=>{
    if(anovaData.rows.length>=maxRows)return;
    const index=anovaData.rows.length;anovaData.rows.push(anovaData.names.map(()=>""));renderAnovaTable();
    inputs.querySelector('[data-row="'+index+'"][data-col="0"]').focus();
  };
  inputs.querySelector("#anova-add-group").onclick=()=>{
    if(anovaData.names.length>=maxGroups)return;
    const index=anovaData.names.length;
    let n=index+1;while(anovaData.names.some(s=>s.trim().toLowerCase()==="group "+n))n++;
    anovaData.names.push("Group "+n);anovaData.rows.forEach(row=>row.push(""));renderAnovaTable();
    inputs.querySelector('[data-name="'+index+'"]').focus();run();
  };
  inputs.querySelector("#anova-remove-group").onclick=()=>{
    if(anovaData.names.length<=3)return;
    if(anovaData.rows.some(row=>row.at(-1).trim()) && !window.confirm("Remove the last group and its observations?"))return;
    anovaData.names.pop();anovaData.rows.forEach(row=>row.pop());renderAnovaTable();
    if(anovaData.names.length===3)inputs.querySelector("#anova-add-group").focus();
    run();
  };
  inputs.querySelector("#anova-file").onchange=async ev=>{
    const file=ev.target.files[0], stamp=++importVersion;
    const status=inputs.querySelector("#anova-import-status");
    if(!file)return;
    try{
      if(file.size>1024*1024)throw Error("Choose a CSV file smaller than 1 MB.");
      const next=parseAnovaCsv(await file.text());
      if(stamp!==importVersion||mode.value!=="anova")return;
      anovaData=next;renderAnovaTable();run();
      status.textContent="Imported "+next.names.length+" groups from "+next.rows.length+" data rows.";
    }catch(err){
      if(stamp!==importVersion||mode.value!=="anova")return;
      status.textContent="CSV not imported. "+err.message+" Your table was not changed.";
    }finally{ev.target.value="";}
  };
}
function renderAnovaChart(names,groups){
  const chart=document.querySelector("#anova-chart"), points=groups.flat();
  const lo=Math.min(...points),hi=Math.max(...points);
  const x=n=> 7+486*(hi===lo?.5:(n-lo)/(hi-lo));
  const tick=n=>Number(n.toPrecision(5)).toString();
  chart.hidden=false;
  chart.innerHTML='<h3>Group distributions</h3><p class="hint">Each dot is one observation. The vertical mark shows the group mean. Repeated or nearby values can overlap.</p>'+
    '<div class="anova-dotplot" role="group" aria-label="Group observations on a shared scale">'+
    groups.map((group,i)=>{
      const avg=mean(group), spread=Math.sqrt(group.reduce((s,x)=>s+(x-avg)**2,0)/(group.length-1)), counts=new Map();
      const dots=group.slice().sort((a,b)=>a-b).map(n=>{
        const px=x(n), bin=Math.round(px/8), offset=counts.get(bin)??0;counts.set(bin,offset+1);
        return '<circle cx="'+px+'" cy="'+[29,19,39,10,48][offset%5]+'" r="4.5"><title>'+escapeHtml(String(n))+'</title></circle>';
      }).join("");
      return '<div class="anova-plot-row"><div class="anova-plot-label"><strong>'+escapeHtml(names[i])+'</strong><span>n = '+group.length+' · mean '+escapeHtml(tick(avg))+' · SD '+escapeHtml(tick(spread))+'</span></div>'+
        '<svg viewBox="0 0 500 58" aria-hidden="true" focusable="false" preserveAspectRatio="none"><path d="M 7 29 H 493" class="anova-axis-line"/>'+dots+
        '<line class="anova-mean" x1="'+x(avg)+'" x2="'+x(avg)+'" y1="2" y2="56"><title>Group mean</title></line></svg></div>';
    }).join("")+'<div class="anova-plot-scale"><span>'+escapeHtml(tick(lo))+'</span><span>Observation value</span><span>'+escapeHtml(tick(hi))+'</span></div></div>';
}


function build(){
  importVersion++;
  const anova=mode.value==="anova";
  document.querySelector("#difference-label").textContent=anova?"Largest mean gap":"Estimated difference";
  document.querySelector("#stat-label").textContent=anova?"F statistic":"Test statistic";
  if(anova)buildAnova();
  else{
    inputs.className="fields";
    inputs.innerHTML=schemas[mode.value].map(([label,id,value])=>'<label>'+label+'<input id="'+id+'" type="number" step="any" value="'+value+'"></label>').join("");
    document.querySelector("#anova-chart").hidden=true;
  }
  run();
}
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
function computeAnova(groups){
  const averages=groups.map(mean), all=groups.flat(), grand=mean(all);
  const ssBetween=groups.reduce((s,g,i)=>s+g.length*(averages[i]-grand)**2,0);
  const ssWithin=groups.reduce((s,g,i)=>s+g.reduce((q,x)=>q+(x-averages[i])**2,0),0);
  const dfBetween=groups.length-1, dfWithin=all.length-groups.length, mse=ssWithin/dfWithin;
  if(!(mse>0))return null;
  const stat=ssBetween/dfBetween/mse;
  const p=clamp(regBeta(dfWithin/(dfWithin+dfBetween*stat),dfWithin/2,dfBetween/2),0,1);
  const comparisonCount=groups.length*(groups.length-1)/2, pairs=[];
  averages.forEach((avg,i)=>{for(let j=i+1;j<groups.length;j++){
    const difference=avg-averages[j], se=Math.sqrt(mse*(1/groups[i].length+1/groups[j].length));
    const t=Math.abs(difference/se), raw=regBeta(dfWithin/(dfWithin+t*t),dfWithin/2,.5);
    pairs.push({i,j,difference,p:Math.min(1,raw*comparisonCount)});
  }});
  return {stat,p,diff:Math.max(...averages)-Math.min(...averages),dfBetween,dfWithin,pairs};
}
function run(){const a=Number(document.querySelector("#alpha").value);let diff,st,p,assume,explain,follow="";
if(!(a>0&&a<1))return bad("Enter a significance level between 0 and 1.");
if(mode.value==="prop"){const x1=+val("a1"),n1=+val("n1"),x2=+val("a2"),n2=+val("n2");if(!(n1>0&&n2>0&&x1>=0&&x1<=n1&&x2>=0&&x2<=n2))return bad();const p1=x1/n1,p2v=x2/n2,po=(x1+x2)/(n1+n2);diff=p1-p2v;st=diff/Math.sqrt(po*(1-po)*(1/n1+1/n2));p=p2(normalCdf(st));assume=Math.min(x1,n1-x1,x2,n2-x2)>=5?"Success/failure counts support the normal approximation. Independence still comes from the study design.":"At least one success/failure count is small; use an exact method or a larger sample.";explain="Difference is A proportion minus B proportion.";}
else if(mode.value==="means"){const m1=+val("m1"),s1=+val("s1"),n1=+val("n1"),m2=+val("m2"),s2=+val("s2"),n2=+val("n2");if(!(s1>0&&s2>0&&n1>=2&&n2>=2))return bad();diff=m1-m2;const se=Math.sqrt(s1*s1/n1+s2*s2/n2);st=diff/se;const df=(s1*s1/n1+s2*s2/n2)**2/((s1*s1/n1)**2/(n1-1)+(s2*s2/n2)**2/(n2-1));p=p2(tCdf(st,df));assume="Welch's t procedure does not assume equal variances. Check independent sampling and serious skew/outliers, especially for small groups.";explain=`Welch df ≈ ${fmt(df,1)}. Difference is A mean minus B mean.`;}
else if(mode.value==="paired"){const md=+val("md"),sd=+val("sd"),n=+val("n");if(!(sd>0&&n>=2))return bad();diff=md;st=md/(sd/Math.sqrt(n));p=p2(tCdf(st,n-1));assume="The analysis is on within-pair differences. Check that pairing is genuine and that difference scores are independent and not severely nonnormal.";explain=`df = ${n-1}. Positive values mean the defined A-minus-B difference is positive.`;}
else if(mode.value==="variance"){const v1=+val("v1"),v2=+val("v2"),n1=+val("n1"),n2=+val("n2");if(!(v1>0&&v2>0&&n1>=2&&n2>=2))return bad();diff=v1-v2;st=v1/v2;p=p2(fCdf(st,n1-1,n2-1));assume="The F procedure is sensitive to nonnormality and outliers. Verify independent samples and approximately normal populations.";explain=`F uses A variance / B variance with df ${n1-1}, ${n2-1}.`;}
else{
  let names,groups;
  try{({names,groups}=readAnova(anovaData));}
  catch(err){return bad(err.message);}
  renderAnovaChart(names,groups);
  const computed=computeAnova(groups);
  if(!computed)return bad("The F test is undefined because there is no within-group variation.",true);
  ({stat:st,p,diff}=computed);
  assume="Check independent observations, roughly normal group distributions, and comparable spreads. ANOVA can detect a difference among means, but the overall test does not tell you which means differ.";
  explain="F("+computed.dfBetween+", "+computed.dfWithin+") compares between-group to within-group variation.";
  if(p<=a){
    const rows=computed.pairs.map(({i,j,difference,p})=>"<tr><th scope=\"row\">"+escapeHtml(names[i])+" − "+escapeHtml(names[j])+"</th><td>"+fmt(difference)+"</td><td>"+pFmt(p)+"</td></tr>");
    follow='<table><caption class="sr-only">Bonferroni follow-up comparisons</caption><thead><tr><th>Pair</th><th>Mean difference</th><th>Adjusted p</th></tr></thead><tbody>'+rows.join("")+'</tbody></table><p class="hint">Bonferroni-adjusted exploratory follow-ups. Interpret them with the study context.</p>';
  }
}
document.querySelector("#difference").textContent=fmt(diff);document.querySelector("#stat").textContent=fmt(st);document.querySelector("#pvalue").textContent=pFmt(p);document.querySelector("#assumptions").innerHTML=`<h3>Before trusting the number</h3><p>${assume}</p>`;document.querySelector("#result").innerHTML=`<h3>${p<=a?"Evidence of a difference":"Insufficient evidence of a difference"}</h3><p>At α = ${a}, ${p<=a?"reject":"do not reject"} equality for the selected comparison. ${explain}</p><p>Statistical evidence does not establish practical importance or causation.</p>`;document.querySelector("#followup").innerHTML=follow;}
function val(id){return document.querySelector("#"+id).value;}
function bad(message="Each sample needs valid values and enough observations for its procedure.",keepChart=false){
  document.querySelector("#result").innerHTML='<h3>Check inputs</h3><p>'+escapeHtml(message)+'</p>';
  for(const id of ["#difference","#stat","#pvalue"])document.querySelector(id).textContent="—";
  for(const id of ["#assumptions","#followup"])document.querySelector(id).replaceChildren();
  if(!keepChart)document.querySelector("#anova-chart").hidden=true;
}
const q=new URLSearchParams(location.search);
if(q.get("lab")==="anova")mode.value="anova";
mode.onchange=build;
document.querySelector("#run").onclick=run;
document.querySelector("#reset").onclick=()=>{if(mode.value==="anova")anovaData=newExample();build();};
build();
