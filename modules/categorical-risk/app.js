// Pure calculations shared by all lab panels. Display rounding is a UI concern.
const CatMath = (() => {
  const maxFisherRows = 10000;
  const sum = (xs) => xs.reduce((acc, x) => acc + x, 0);
  const isCount = (n) => Number.isSafeInteger(n) && n >= 0;
  function parseCount(raw) {
    const s = String(raw).trim();
    if (!/^\d+$/.test(s) || !isCount(Number(s))) throw new Error("Enter a whole, nonnegative count in every cell.");
    return Number(s);
  }
  function countTotal(counts) {
    if (!counts.every(isCount)) throw new Error("Enter a whole, nonnegative count in every cell.");
    const total = sum(counts);
    if (!Number.isSafeInteger(total)) throw new Error("The total exceeds this lab's exact whole-number range.");
    if (!total) throw new Error("Enter at least one positive count.");
    return total;
  }
  function margins(observed, fixed = false) {
    if (!Array.isArray(observed) || observed.length < 2 || !Array.isArray(observed[0])
      || observed[0].length < 2 || !observed.every((r) => Array.isArray(r) && r.length === observed[0].length)
      || (fixed && (observed.length !== 2 || observed[0].length !== 2))) {
      throw new Error(fixed ? "Enter a 2 × 2 table." : "Enter a rectangular table with at least two rows and columns.");
    }
    const total = countTotal(observed.flat());
    return { total, rowTotals: observed.map(sum), colTotals: observed[0].map((_, j) => sum(observed.map((r) => r[j]))) };
  }
  function logGamma(z) {
    const c = [676.5203681218851, -1259.1392167224028, 771.3234287776531,
      -176.6150291621406, 12.507343278686905, -0.13857109526572012,
      9.9843695780195716e-6, 1.5056327351493116e-7];
    z -= 1;
    let y = 0.9999999999998099;
    for (let i = 0; i < c.length; i++) y += c[i] / (z + i + 1);
    const t = z + c.length - 0.5;
    return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(y);
  }
  function chiSquareRightTail(stat, df) {
    if (!(stat >= 0) || !Number.isInteger(df) || df < 1) throw new Error("Invalid chi-square inputs.");
    if (stat === Infinity) return 0;
    const a = df / 2, x = stat / 2;
    if (!x) return 1;
    const factor = Math.exp(-x + a * Math.log(x) - logGamma(a));
    const eps = 2e-14, tiny = 1e-300;
    if (x < a + 1) {
      let term = 1 / a, series = term;
      for (let n = 1; n <= 20000; n++) {
        term *= x / (a + n);
        series += term;
        if (Math.abs(term) < Math.abs(series) * eps) break;
      }
      return Math.max(0, Math.min(1, 1 - factor * series));
    }
    let b = x + 1 - a, c = 1 / tiny, d = 1 / b, h = d;
    for (let i = 1; i <= 20000; i++) {
      const an = i * (a - i);
      b += 2;
      d = an * d + b;
      if (Math.abs(d) < tiny) d = tiny;
      c = b + an / c;
      if (Math.abs(c) < tiny) c = tiny;
      d = 1 / d;
      const delta = d * c;
      h *= delta;
      if (Math.abs(delta - 1) < eps) break;
    }
    return Math.max(0, Math.min(1, factor * h));
  }
  function chiSummary(expected, contributions, df) {
    const es = expected.flat();
    const stat = sum(contributions.flat());
    return { stat, df, p: chiSquareRightTail(stat, df), minExpected: Math.min(...es), belowFive: es.filter((x) => x < 5).length };
  }
  function pearson(observed) {
    const { rowTotals, colTotals, total } = margins(observed);
    if (rowTotals.includes(0) || colTotals.includes(0)) {
      throw new Error("Every row and column needs a positive total to compute Pearson's expected counts and contributions.");
    }
    const expected = rowTotals.map((r) => colTotals.map((c) => r * c / total));
    const contributions = observed.map((row, i) => row.map((o, j) => (o - expected[i][j]) ** 2 / expected[i][j]));
    return { observed, expected, contributions, rowTotals, colTotals, total,
      ...chiSummary(expected, contributions, (rowTotals.length - 1) * (colTotals.length - 1)) };
  }
  function gof(observed, percentages) {
    if (!Array.isArray(observed) || !Array.isArray(percentages) || observed.length < 2 || observed.length !== percentages.length) {
      throw new Error("Enter one count and expected percentage for each category.");
    }
    const total = countTotal(observed);
    if (!percentages.every((x) => typeof x === "number" && Number.isFinite(x) && x > 0 && x <= 100)
      || Math.abs(sum(percentages) - 100) > 1e-8) {
      throw new Error("Expected percentages must be positive and total 100%.");
    }
    const expected = percentages.map((x) => total * x / 100);
    if (expected.includes(0)) throw new Error("An expected count is too small to represent.");
    const contributions = observed.map((o, j) => (o - expected[j]) ** 2 / expected[j]);
    return { observed, expected, contributions, total, ...chiSummary(expected, contributions, observed.length - 1) };
  }
  function logAdd(a, b) {
    if (a === -Infinity) return b;
    if (b === -Infinity) return a;
    return Math.max(a, b) + Math.log1p(Math.exp(-Math.abs(a - b)));
  }
  function fisher(observed) {
    const { rowTotals, colTotals, total } = margins(observed, true);
    const [r, r2] = rowTotals, [k] = colTotals, xObs = observed[0][0];
    const minA = Math.max(0, k - r2), maxA = Math.min(r, k);
    if (maxA - minA + 1 > maxFisherRows) throw new Error("These margins yield more than 10,000 lookup rows, the lab's display limit.");
    // Build unnormalized masses from the observed table by ratios in log space.
    // This preserves small p-values and avoids factorial overflow, nearly equal
    // huge log binomial terms, and underflow at the ends of the support.
    const weightRatio = (a) => {
      const b = r - a, c = k - a, d = r2 - c;
      return [BigInt(b) * BigInt(c), BigInt(a + 1) * BigInt(d + 1)];
    };
    const step = (a) => {
      const [n, den] = weightRatio(a);
      // log1p preserves comparisons when the two products are nearly equal.
      return n < den / 2n || den < n / 2n
        ? Math.log(Number(n) / Number(den))
        : Math.log1p(Number(n - den) / Number(den));
    };
    const weights = [];
    weights[xObs - minA] = 0;
    for (const direction of [1, -1]) {
      let w = 0, residual = 0;
      for (let a = xObs + direction; minA <= a && a <= maxA; a += direction) {
        const term = direction * step(direction > 0 ? a - 1 : a) - residual;
        const next = w + term;
        residual = (next - w) - term;
        w = next;
        weights[a - minA] = w;
      }
    }
    // Compare integer products near ties, not rounded probabilities. This
    // includes exact ties but excludes masses slightly above the observed one.
    const isIncluded = (w, a) => {
      if (Math.abs(w) > 1e-8) return w < 0;
      let numerator = 1n, denominator = 1n;
      for (let i = Math.min(a, xObs); i < Math.max(a, xObs); i++) {
        const [n, d] = weightRatio(i);
        numerator *= n;
        denominator *= d;
      }
      return a >= xObs ? numerator <= denominator : denominator <= numerator;
    };
    const logZ = weights.reduce(logAdd, -Infinity);
    let logTail = -Infinity;
    const rows = weights.map((w, i) => {
      const a = minA + i, c = k - a;
      const included = isIncluded(w, a);
      if (included) logTail = logAdd(logTail, w);
      const logMass = w - logZ;
      return { a, b: r - a, c, d: r2 - c, mass: Math.exp(logMass), logMass, included, observed: a === xObs };
    });
    const logP = Math.min(0, logTail - logZ);
    return { rows, p: Math.exp(logP), logP, observedMass: Math.exp(-logZ), observedLogMass: -logZ,
      rowTotals, colTotals, total, minA, maxA };
  }
  function mcnemar(observed) {
    margins(observed, true);
    const b = observed[0][1], c = observed[1][0], discordant = b + c;
    if (!discordant) return { b, c, discordant, stat: null, df: 1, p: null };
    const stat = (Math.abs(b - c) - 1) ** 2 / discordant;
    return { b, c, discordant, stat, df: 1, p: chiSquareRightTail(stat, 1) };
  }
  function relativeRisk(observed) {
    const { rowTotals } = margins(observed, true);
    const risk1 = rowTotals[0] ? observed[0][0] / rowTotals[0] : null;
    const risk2 = rowTotals[1] ? observed[1][0] / rowTotals[1] : null;
    const ratio = risk1 === null || risk2 === null ? null
      : risk2 ? risk1 / risk2 : risk1 ? Infinity : null;
    return { risk1, risk2, ratio };
  }
  return { parseCount, pearson, gof, fisher, mcnemar, relativeRisk, chiSquareRightTail, maxFisherRows };
})();
// Course entries live only in this document. No network requests or persistent storage.
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const modes = {
    independence: ["Independence", "One sample classified by two categorical variables.", "What are the observational units and variables? Which cells matter most, and what conclusion can the design support?"],
    homogeneity: ["Homogeneity", "Independent groups classified by one common categorical outcome.", "How were the groups sampled? Compare their outcome distributions and use the evidence to justify your interpretation."],
    fisher: ["Fisher’s exact test", "A two-sided conditional calculation for a 2 × 2 table, holding both sets of margins fixed.", "Which tables enter the two-sided sum? Explain how you used their probabilities, not just their position in the list."],
    mcnemar: ["McNemar’s test", "Matched binary outcomes. Each pair is counted once: row = first measurement, column = second measurement. Keep the same category order on both axes.", "Which pairs changed category in each direction? What do the discordant counts, design, and p-value allow you to conclude?"],
    gof: ["Goodness of fit", "One categorical variable compared with a specified percentage model. The model percentages are given, not estimated from these counts.", "Which categories depart most from the model? Use the design, expected counts, and p-value to explain the evidence."]
  };
  const seq = n => Array.from({length:n}, (_,i) => i);
  const esc = value => String(value).replace(/[&<>"']/g, x => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[x]));
  const fmt = x => x === null ? "Not defined" : x === Infinity ? "∞" : x === 0 ? "0" : Math.abs(x) < 0.0001 ? x.toExponential(5) : String(Number(x.toPrecision(7)));
  const prob = (p, logp) => {
    if (p === null) return "Not defined";
    if (p === 0 && Number.isFinite(logp)) {
      const l = logp / Math.LN10, e = Math.floor(l);
      return (10 ** (l-e)).toFixed(5) + "e" + e;
    }
    return p === 0 ? "< 5e-324" : fmt(p);
  };
  const pct = x => fmt(100*x) + "%";
  const formula = f => '<code class="formula">' + esc(f) + '</code>';
  const metric = (label,value,id="") => '<div class="metric"><span>'+esc(label)+'</span><strong'+(id?' id="'+id+'"':'')+'>'+esc(value)+'</strong></div>';
  const wrap = (html,label) => '<div class="scroll" role="region" tabindex="0" aria-label="'+esc(label)+'">'+html+'</div>';
  const table = (caption, headings, body) => wrap('<table><caption>'+esc(caption)+'</caption><thead><tr>'+headings.map(h=>'<th scope="col">'+esc(h)+'</th>').join("")+'</tr></thead><tbody>'+body+'</tbody></table>',caption);
  const dataRow = (name, data) => '<tr><th scope="row">'+esc(name)+'</th>'+data.map(x=>'<td>'+esc(x)+'</td>').join("")+'</tr>';
  const excel = (intro, lines) => '<details class="excel"><summary>Reproduce in Excel</summary><p>'+intro+'</p><ul>'+lines.map(x=>'<li>'+x+'</li>').join("")+'</ul></details>';
  const defaults = key => {
    let v,r,c;
    if(key==="gof") return {n:4,rows:["Billing","Delivery","Product","Service"],v:["18","22","35","25"],pct:["25","25","25","25"]};
    if(key==="independence"){v=[[18,102],[32,88]];r=["New process","Current process"];c=["Failure","No failure"];}
    if(key==="homogeneity"){v=[[10,8,12],[8,12,10]];r=["Group 1","Group 2"];c=["Outcome 1","Outcome 2","Outcome 3"];}
    if(key==="fisher"){v=[[2,6],[5,1]];r=["Group 1","Group 2"];c=["Outcome 1","Outcome 2"];}
    if(key==="mcnemar"){v=[[10,12],[3,15]];r=["Yes","No"];c=["Yes","No"];}
    return {n:r.length,m:c.length,rows:r,cols:c,v:v.map(row=>row.map(String))};
  };
  const state = Object.fromEntries(Object.keys(modes).map(key=>[key,defaults(key)]));
  let mode = "independence", lookup = null, pageNo=0;
  const PAGE = 16, current = () => state[mode];
  const rowName = i => (current().rows[i]||"").trim() || (mode==="gof"?"Category ":"Row ")+(i+1);
  const colName = i => (current().cols[i]||"").trim() || "Column "+(i+1);
  const opts = n => seq(11).map(i=>'<option value="'+(i+2)+'"'+(i+2===n?' selected':'')+'>'+(i+2)+'</option>').join("");
  const dimension = (id,name,n) => '<label for="'+id+'">'+name+'<select id="'+id+'">'+opts(n)+'</select></label>';
  function makeShape(){
    const s=current();
    $("shape").innerHTML = mode==="gof" ? dimension("nRows","Categories",s.n) : ["independence","homogeneity"].includes(mode) ?
      dimension("nRows","Rows",s.n)+dimension("nCols","Columns",s.m) : '<span class="fixed">Fixed table · 2 rows × 2 columns</span>';
  }
  const entryField = (id,value,name,isPct=false) => '<input id="'+id+'" type="number" inputmode="'+(isPct?'decimal':'numeric')+'" min="0" step="'+(isPct?'any':'1')+'"'+(isPct?' max="100"':'')+' value="'+esc(value??"")+'" aria-label="'+esc(name)+'">';
  function labelFields(){
    const s=current(), labels = (arr,key,n,axis) => seq(n).map(i=>'<label>'+axis+' '+(i+1)+'<input data-axis="'+key+'" data-index="'+i+'" type="text" maxlength="45" value="'+esc(arr[i]??"")+'" placeholder="'+axis+' '+(i+1)+'"></label>').join("");
    return '<details class="no-print"><summary>Edit category labels</summary><div class="label-grid">'+labels(s.rows,"rows",s.n,mode==="gof"?"Category":"Row")+(mode==="gof"?"":labels(s.cols,"cols",s.m,"Column"))+'</div></details>';
  }
  function renderEntry(){
    const s=current();let markup;
    if(mode==="gof"){
      const body=seq(s.n).map(i=>'<tr><th scope="row" data-rowhead="'+i+'">'+esc(rowName(i))+'</th><td>'+entryField('gofObs'+i,s.v[i],rowName(i)+' observed count')+'</td><td>'+entryField('gofPct'+i,s.pct[i],rowName(i)+' expected percentage',true)+'</td></tr>').join("");
      markup=table("One-way table",["Category","Observed","Expected %"],body);
    } else {
      const heads=seq(s.m).map(j=>'<th scope="col" data-colhead="'+j+'">'+esc(colName(j))+'</th>').join("");
      const rows=seq(s.n).map(i=>'<tr><th scope="row" data-rowhead="'+i+'">'+esc(rowName(i))+'</th>'+seq(s.m).map(j=>'<td>'+entryField("cell-"+i+"-"+j,s.v[i]?.[j],rowName(i)+', '+colName(j)+' count')+'</td>').join("")+'</tr>').join("");
      const cap=mode==="mcnemar"?"Paired table: first measurement ↓ / second measurement →":"Observed two-way table";
      markup=wrap('<table><caption>'+cap+'</caption><thead><tr><th scope="col">'+(mode==="mcnemar"?"First / second":"Row / column")+'</th>'+heads+'</tr></thead><tbody>'+rows+'</tbody></table>',cap);
    }
    $("entry").innerHTML=markup+labelFields();
  }
  function setStatus(message,bad=false){$("status").textContent=message;$("status").className=bad?"error":"";}
  function stale(message="Entries changed. Calculate to update the results."){
    $("readout").replaceChildren();lookup=null;setStatus(message);
  }
  function changeMode(next){
    mode=Object.hasOwn(modes,next)?next:"independence";$("analysisMode").value=mode;
    $("modeContext").textContent=modes[mode][1];$("focusQuestion").textContent=modes[mode][2];
    $("entryHelp").textContent=mode==="gof"?"Enter whole counts and model percentages totaling 100. Use 25 for 25%.":"Enter nonnegative whole counts, not percentages. Edit the category labels for your own data.";
    makeShape();renderEntry();compute(false);
  }
  $("analysisMode").addEventListener("change",()=>{
    changeMode($("analysisMode").value);
    const url=new URL(location.href);if(mode==="independence")url.searchParams.delete("lab");else url.searchParams.set("lab",mode);
    if(location.protocol!=="file:")history.replaceState(null,"",url.pathname+url.search+url.hash);
  });
  $("shape").addEventListener("change",e=>{
    if(!["nRows","nCols"].includes(e.target.id))return;
    const s=current();s[e.target.id==="nRows"?"n":"m"]=Number(e.target.value);
    renderEntry();stale("Table size changed. Fill any new cells, then calculate.");
  });
  $("entry").addEventListener("input",e=>{
    const t=e.target,s=current();t.removeAttribute("aria-invalid");
    if(t.hasAttribute("data-axis")){
      const i=Number(t.dataset.index),axis=t.dataset.axis;s[axis][i]=t.value;
      const h=$("entry").querySelector('[data-'+(axis==="rows"?'row':'col')+'head="'+i+'"]');if(h)h.textContent=axis==="rows"?rowName(i):colName(i);
      if(mode==="gof"){
        $("gofObs"+i).setAttribute("aria-label",rowName(i)+" observed count");$("gofPct"+i).setAttribute("aria-label",rowName(i)+" expected percentage");
      } else seq(s.n).forEach(r=>seq(s.m).forEach(c=>$("cell-"+r+"-"+c).setAttribute("aria-label",rowName(r)+", "+colName(c)+" count")));
    } else if(mode==="gof"){
      const match=t.id.match(/^gof(Obs|Pct)(\d+)$/);if(!match)return;
      s[match[1]==="Obs"?"v":"pct"][Number(match[2])]=t.value;
    } else {
      const m=t.id.match(/^cell-(\d+)-(\d+)$/);if(!m)return;
      (s.v[+m[1]]??=[])[+m[2]]=t.value;
    }
    stale();
  });
  $("blank").addEventListener("click",()=>{
    const s=current();s.rows=[];s.v=[];if(mode==="gof")s.pct=[];else {s.cols=[];if(mode==="mcnemar"){s.rows=["Yes","No"];s.cols=["Yes","No"];}}
    renderEntry();stale("Table cleared. Enter your counts and calculate.");(mode==="gof"?$("gofObs0"):$("cell-0-0")).focus();
  });
  $("reset").addEventListener("click",()=>{state[mode]=defaults(mode);changeMode(mode);setStatus("Starting table restored and calculated.");});
  function readField(id,percent=false){
    const t=$(id);
    try {
      if(t.validity.badInput)throw new Error();
      if(!percent)return CatMath.parseCount(t.value);
      if(t.value.trim()===""||!Number.isFinite(t.valueAsNumber)||t.valueAsNumber<=0||t.valueAsNumber>100)throw new Error();
      return t.valueAsNumber;
    } catch {
      t.setAttribute("aria-invalid","true");
      const e=new Error(t.getAttribute("aria-label")+": "+(percent?"enter a percentage greater than 0 and no more than 100.":"enter a whole, nonnegative count (including zero)."));e.input=t;throw e;
    }
  }
  const coords = (r,c) => String.fromCharCode(65+c)+r;
  function observedTable(data,rt,ct,N){
    return table("Observed counts and margins",["Row / column",...ct.map((_,j)=>colName(j)),"Row total"],data.map((r,i)=>dataRow(rowName(i),[...r,rt[i]])).join("")+dataRow("Column total",[...ct,N]));
  }
  const excelMargin=(n,m)=>{
    const last=coords(n+1,m),col=coords(2,m+1),lastR=n+1,totR=n+2,grand=coords(totR,m+1);
    return 'Put the '+n+' × '+m+' observed counts in '+formula("B2:"+last)+'. Row totals go in '+formula(col)+
      ' down ('+formula("=SUM(B2:"+coords(2,m)+")")+'); column totals in '+formula("B"+totR)+' across ('+
      formula("=SUM(B2:B"+lastR+")")+'). Grand total in '+formula(grand)+': '+formula("=SUM(B2:"+last+")")+'.';
  };
  function expectedFacts(r,n){
    return '<p><strong>Expected-count diagnostics:</strong> minimum '+fmt(r.minExpected)+'; '+r.belowFive+' of '+n+' cells below 5 ('+pct(r.belowFive/n)+'). Compare these values with your course criterion.</p>';
  }
  function pearsonResults(v){
    const r=CatMath.pearson(v),n=v.length,m=v[0].length,E=r.expected,C=r.contributions;
    let body="";
    v.forEach((row,i)=>row.forEach((o,j)=>{body+=dataRow(rowName(i)+" / "+colName(j),[o,fmt(E[i][j]),fmt(o-E[i][j]),fmt(C[i][j])]);}));
    let out='<div class="metrics">'+metric("Pearson χ²",fmt(r.stat),"chi")+metric("Degrees of freedom",r.df,"df")+metric("Right-tail p",prob(r.p),"p")+'</div>';
    out+=observedTable(v,r.rowTotals,r.colTotals,r.total)+'<div class="part"><h3>From expected counts to χ²</h3><p>E = row total × column total / N. For the first cell: '+r.rowTotals[0]+' × '+r.colTotals[0]+' / '+r.total+' = '+fmt(E[0][0])+'.</p>';
    out+=table("Cell arithmetic (display rounded)",["Cell","Observed O","Expected E","O − E","(O − E)² / E"],body);
    out+='<div class="box"><p>χ² = sum of the last column = '+fmt(r.stat)+'. &nbsp; df = ('+n+' − 1)('+m+' − 1) = '+r.df+'.</p>'+expectedFacts(r,n*m)+'</div></div>';
    if(n===2&&m===2){
      const risk=CatMath.relativeRisk(v);
      out+='<div class="part"><h3>Relative risk · descriptive</h3><p>Event = <strong>'+esc(colName(0))+'</strong> (first column). Denominator = each row’s total.</p>';
      out+='<p>'+esc(rowName(0))+': '+v[0][0]+' / '+r.rowTotals[0]+' = '+pct(risk.risk1)+'; '+esc(rowName(1))+': '+v[1][0]+' / '+r.rowTotals[1]+' = '+pct(risk.risk2)+'.</p><p>Relative risk (row 1 / row 2) = <strong id="rr">'+fmt(risk.ratio)+'</strong>.</p></div>';
    }
    const totR=n+2,totC=coords(2,m+1).replace(/2$/,""),endCol=coords(1,m).replace(/1$/,""),eR=n+5,cR=2*n+8,last=coords(n+1,m),erange="B"+eR+":"+endCol+(eR+n-1),crange="B"+cR+":"+endCol+(cR+n-1),df="(ROWS(B2:"+last+")-1)*(COLUMNS(B2:"+last+")-1)";
    out+=excel(excelMargin(n,m),[
      'In '+formula("B"+eR)+' (expected counts): '+formula("=$"+totC+"2*B$"+totR+"/$"+totC+"$"+totR)+'. Fill across and down the '+n+' × '+m+' block.',
      'In '+formula("B"+cR)+' (contributions): '+formula("=(B2-B"+eR+")^2/B"+eR)+'. Fill across and down. Statistic: '+formula("=SUM("+crange+")")+'.',
      'df: '+formula("="+df)+'. Right-tail p: '+formula("=CHISQ.DIST.RT(SUM("+crange+"),"+df+")")+'.',
      'Independent cross-check: '+formula("=CHISQ.TEST(B2:"+last+","+erange+")")+' returns the p-value, not χ².'
    ]);
    return out;
  }
  function gofResults(v,percentages){
    const r=CatMath.gof(v,percentages),n=v.length,last=n+1;
    let out='<div class="metrics">'+metric("Pearson χ²",fmt(r.stat),"chi")+metric("Degrees of freedom",r.df,"df")+metric("Right-tail p",prob(r.p),"p")+'</div>';
    out+='<p>N = '+r.total+'. Expected count = N × model proportion. For the first category: '+r.total+' × '+fmt(percentages[0]/100)+' = '+fmt(r.expected[0])+'.</p>';
    out+=table("Category arithmetic (display rounded)",["Category","Observed O","Model %","Expected E","O − E","(O − E)² / E"],v.map((o,i)=>dataRow(rowName(i),[o,fmt(percentages[i]),fmt(r.expected[i]),fmt(o-r.expected[i]),fmt(r.contributions[i])])).join(""));
    out+='<div class="box"><p>χ² = sum of the contributions = '+fmt(r.stat)+'. &nbsp; df = categories − 1 = '+n+' − 1 = '+r.df+'.</p>'+expectedFacts(r,n)+'</div>';
    return out+excel('Place counts in '+formula("B2:B"+last)+' and model percentages in '+formula("C2:C"+last)+'. Type percentages in Excel as 25%, not 25.',[
      'Expected in D2: '+formula("=SUM($B$2:$B$"+last+")*C2")+'. Contribution in E2: '+formula("=(B2-D2)^2/D2")+'. Fill both down.',
      'χ²: '+formula("=SUM(E2:E"+last+")")+'. df: '+formula("=ROWS(B2:B"+last+")-1")+'.',
      'Right-tail p: '+formula("=CHISQ.DIST.RT(SUM(E2:E"+last+"),ROWS(B2:B"+last+")-1)")+'. Cross-check: '+formula("=CHISQ.TEST(B2:B"+last+",D2:D"+last+")")+'.'
    ]);
  }
  function groupedMassFormula(rows){
    const parts=[];let start=null;
    for(let i=0;i<=rows.length;i++){
      const inc=i<rows.length&&rows[i].included;
      if(inc&&start===null)start=i+2;
      if(!inc&&start!==null){const end=i+1;parts.push(start===end?"H"+end:"H"+start+":H"+end);start=null;}
    }
    return "=SUM("+parts.join(",")+")";
  }
  function fisherResults(v){
    const r=CatMath.fisher(v);lookup=r;pageNo=Math.floor((v[0][0]-r.minA)/PAGE);
    const included=r.rows.filter(x=>x.included).length;
    let out='<div class="metrics">'+metric("Observed table mass",prob(r.observedMass,r.observedLogMass))+metric("Tables in sum",included+" / "+r.rows.length)+metric("Two-sided exact p",prob(r.p,r.logP),"p")+'</div>';
    out+=observedTable(v,r.rowTotals,r.colTotals,r.total);
    out+='<div class="part"><h3>Exact lookup · fixed margins</h3><p>Let <em>a</em> be the upper-left count. For each possible <em>a</em> ('+r.minA+' through '+r.maxA+'), the margins determine <em>b</em>, <em>c</em>, and <em>d</em> in row order. Each line below is a complete 2 × 2 table.</p>';
    out+='<div class="box"><p>P(A = a) = C('+r.colTotals[0]+', a) × C('+r.colTotals[1]+', '+r.rowTotals[0]+' − a) / C('+r.total+', '+r.rowTotals[0]+'), where C counts combinations.</p><p>Include every table whose probability is <strong>less than or equal to</strong> the observed table probability, including ties. The sum of the included masses is '+prob(r.p,r.logP)+'. This is not necessarily twice one tail. Displayed masses are rounded; inclusion uses unrounded values.</p></div>';
    out+='<div id="lookup"></div></div>';
    out+=excel(excelMargin(2,2)+' In G2 downward, list feasible upper-left counts in increasing order, starting at '+r.minA+'.',[
      'Mass of each table in H2: '+formula("=HYPGEOM.DIST(G2,$D$2,$B$4,$D$4,FALSE)")+'. Fill down for all '+r.rows.length+' tables. Parameters: upper-left count, first-row total, first-column total, grand total. If a margin fixes the only feasible table, its conditional mass is 1, even if Excel rejects a zero parameter.',
      'Mass of the observed table: '+formula("=HYPGEOM.DIST(B2,D2,B4,D4,FALSE)")+'.',
      'Two-sided p for these margins and counts: '+formula(groupedMassFormula(r.rows))+'. This adds the included rows in column H, not all lookup rows. Degrees of freedom and a χ² statistic are not used.'
    ]);
    return out;
  }
  function renderLookup(){
    if(!lookup||!$("lookup"))return;
    const r=lookup,totalPages=Math.ceil(r.rows.length/PAGE),start=pageNo*PAGE,end=Math.min(start+PAGE,r.rows.length);
    const body=r.rows.slice(start,end).map(x=>'<tr class="'+(x.included?'included ':'')+(x.observed?'observed':'')+'"><th scope="row">'+x.a+'</th><td>'+x.b+'</td><td>'+x.c+'</td><td>'+x.d+'</td><td>'+prob(x.mass,x.logMass)+'</td><td>'+(x.included?'Included':'Not included')+(x.observed?' · observed':'')+'</td></tr>').join("");
    const cap="Fixed-margin tables "+(start+1)+"–"+end+" of "+r.rows.length;
    const pager=totalPages>1?'<div class="pager no-print" aria-label="Lookup pages"><button class="ghost" id="prevLookup" type="button"'+(pageNo===0?' disabled':'')+'>Previous</button><span>Page '+(pageNo+1)+' / '+totalPages+'</span><button class="ghost" id="nextLookup" type="button"'+(pageNo===totalPages-1?' disabled':'')+'>Next</button><button class="link-btn" id="obsLookup" type="button">Observed page</button></div>':'';
    $("lookup").innerHTML=pager+wrap('<table class="lookup"><caption>'+cap+'</caption><thead><tr>'+["a","b","c","d","P(A = a)","In two-sided p?"].map(x=>'<th scope="col">'+x+'</th>').join("")+'</tr></thead><tbody>'+body+'</tbody></table>',cap);
  }
  $("readout").addEventListener("click",e=>{
    const id=e.target.id;
    if(!lookup||!["prevLookup","nextLookup","obsLookup"].includes(id))return;
    if(id==="prevLookup")pageNo--;else if(id==="nextLookup")pageNo++;else pageNo=Math.floor((lookup.rows.findIndex(r=>r.observed))/PAGE);
    renderLookup();const btn=$(id);if(btn&&!btn.disabled)btn.focus();else $("obsLookup").focus();
    setStatus("Lookup page "+(pageNo+1)+" of "+Math.ceil(lookup.rows.length/PAGE)+".");
  });
  function mcnemarResults(v){
    const r=CatMath.mcnemar(v),[[a,b],[c,d]]=v,total=a+b+c+d;
    let out='<div class="metrics">'+metric("Corrected χ²",fmt(r.stat),"chi")+metric("Degrees of freedom",r.df,"df")+metric("Right-tail p",prob(r.p),"p")+'</div>';
    out+=observedTable(v,[a+b,c+d],[a+c,b+d],total);
    out+='<div class="part"><h3>Trace the matched pairs</h3>'+table("Direction of change",["Cell","Pair transition","Count","Contribution to b + c"],[
      ["a",rowName(0)+" → "+colName(0),a,0],["b",rowName(0)+" → "+colName(1),b,b],
      ["c",rowName(1)+" → "+colName(0),c,c],["d",rowName(1)+" → "+colName(1),d,0]
    ].map(([l,...z])=>dataRow(l,z)).join(""))+'</div>';
    out+='<div class="box"><p>Concordant pairs: a + d = '+a+' + '+d+' = '+(a+d)+'. Discordant pairs: b + c = '+b+' + '+c+' = <strong>'+r.discordant+'</strong>. Course reference: <strong>at least 10 discordant pairs</strong>.</p>';
    if(r.discordant)out+='<p>Triola’s continuity-corrected statistic: χ² = (|b − c| − 1)² / (b + c) = (|'+b+' − '+c+'| − 1)² / '+r.discordant+' = '+fmt(r.stat)+'. Use the χ² right tail with 1 df.</p>';
    else out+='<p>With zero discordant pairs, the denominator is zero. The corrected statistic and its right-tail p-value are undefined.</p>';
    out+='</div>';
    return out+excel('Place the paired counts in '+formula("B2:C3")+' in row order. Then '+formula("C2")+' is b and '+formula("B3")+' is c.',[
      'Discordant count in E2: '+formula("=C2+B3")+'. Concordant count: '+formula("=B2+C3")+'.',
      'Corrected χ² in F2: '+formula("=IF(E2=0,NA(),(ABS(C2-B3)-1)^2/E2)")+'.',
      'Right-tail p: '+formula("=IF(E2=0,NA(),CHISQ.DIST.RT(F2,1))")+'. Here #N/A denotes an undefined calculation rather than a p-value of zero.'
    ]);
  }
  function compute(focusInvalid=true){
    lookup=null;const s=current();
    try{
      let out;
      if(mode==="gof")out=gofResults(seq(s.n).map(i=>readField("gofObs"+i)),seq(s.n).map(i=>readField("gofPct"+i,true)));
      else {
        const v=seq(s.n).map(i=>seq(s.m).map(j=>readField("cell-"+i+"-"+j)));
        out=mode==="fisher"?fisherResults(v):mode==="mcnemar"?mcnemarResults(v):pearsonResults(v);
      }
      $("readout").innerHTML='<section class="panel" aria-labelledby="readoutTitle"><p class="eyebrow">03 &nbsp; / &nbsp; Calculation</p><h2 id="readoutTitle">'+esc(modes[mode][0])+' readout</h2>'+out+'</section>';
      if(mode==="fisher")renderLookup();
      setStatus(focusInvalid?"Calculation updated. Results follow the input table.":"");
    } catch(e){
      $("readout").replaceChildren();lookup=null;setStatus(focusInvalid?e.message:"Enter your counts, then calculate.",focusInvalid);
      if(focusInvalid&&e.input)e.input.focus();
    }
  }
  $("run").addEventListener("click",()=>compute());
  $("entry").addEventListener("keydown",e=>{if(e.key==="Enter"&&e.target.matches("input")){e.preventDefault();compute();}});
  changeMode(new URLSearchParams(location.search).get("lab"));
})();
