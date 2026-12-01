
const fs=require("node:fs"), vm=require("node:vm"), assert=require("node:assert/strict"), path=require("node:path");
const app=fs.readFileSync(path.resolve(__dirname,"../modules/comparing-groups/app.js"),"utf8");
const box={document:{querySelector(){return {};}}};
vm.runInNewContext(app.slice(0,app.indexOf("const q=new URLSearchParams(location.search);")),box);
const check=(source)=>vm.runInNewContext(source,box);
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-10, x+" != "+y);
let result=check("computeAnova([[12,15,14,16,13],[18,17,20,19,16],[14,13,12,15,11]])");
near(result.stat,14);near(result.p,.000729);
assert.equal(result.dfBetween,2);assert.equal(result.dfWithin,12);assert.equal(result.pairs.length,3);
result=check("computeAnova([[1,2,3],[4,5],[8,9],[12,13]])");
near(result.stat,70.71428571428572);near(result.p,.00016255064521807287);assert.equal(result.pairs.length,6);
assert.equal(check("computeAnova([[1,1],[2,2],[3,3]])"),null);
assert.deepEqual(JSON.parse(JSON.stringify(check("readAnova(parseAnovaCsv('\\uFEFF\"A, Shift\",B,\"C\"\"D\",D\\r\\n1,4,8,12\\r\\n2,5,9,13\\r\\n3,,,\\r\\n'))"))),{names:["A, Shift","B","C\"D","D"],groups:[[1,2,3],[4,5],[8,9],[12,13]]});
for(const csv of ["A,B,C\n1,2,3\n2,bad,4","A,B,A\n1,2,3\n2,3,4","A,B,C\n1,2\n2,3","A,B,C\n1,2,3,4\n2,3,4",'A,B,"C\n1,2,3\n2,3,4','A,B,"C"q\n1,2,3\n2,3,4']){
  assert.throws(()=>check("parseAnovaCsv("+JSON.stringify(csv)+")"));
}
for(const value of ["0x10","Infinity","1e200","12foo","NaN"])assert.ok(Number.isNaN(check("numberCell("+JSON.stringify(value)+")")));
assert.equal(check("numberCell('-0.2e2')"),-20);
assert.equal(check("escapeHtml('<img onerror=1>')"),"&lt;img onerror=1&gt;");
console.log("ANOVA numerical, CSV, and text handling checks passed.");

