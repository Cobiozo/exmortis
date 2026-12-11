import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
let passed = 0;
const pass = name => { passed++; console.log("PASS",name); };
const fake = "11111111-1111-4111-8111-111111111111";
const req = (body,token) => new Request("https://example.invalid/audit", {method:"POST",headers:{"content-type":"application/json",...(token?{authorization:"Bearer "+token}:{})},body:JSON.stringify(body)});
const denyNetwork = () => { throw Error("Unexpected network in isolated test"); };
function load(file, resolver, globals={}) {
 const c=ts.transpileModule(fs.readFileSync(file,"utf8"),{fileName:file,reportDiagnostics:true,compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}});
 assert.equal((c.diagnostics||[]).filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,file+" syntax");
 let handler;const exports={};const module={exports};
 vm.runInNewContext(c.outputText,{exports,module,require:resolver,Response,Request,Headers,URL,URLSearchParams,AbortSignal,crypto,console,Buffer,TextEncoder,TextDecoder,atob,btoa,setTimeout,clearTimeout,fetch:denyNetwork,Deno:{serve:h=>handler=h,env:{get:()=>""}},...globals},{filename:file});
 return {exports:module.exports,handler:handler||module.exports.default};
}
const token = (sub,aal="aal1") => "e30."+Buffer.from(JSON.stringify({sub,aal})).toString("base64url")+".test";
const aToken=token("alice"),bToken=token("bob");
const compat=load("supabase/functions/_shared/compat.ts",s=>s.startsWith("npm:nodemailer")?{default:{}}:s==="node:timers"?{setImmediate,clearImmediate}:require(s),{
 Deno:{env:{get:k=>k==="SUPABASE_URL"?"https://example.invalid":"test"}},
 fetch:async (url,opts)=>{
  if(url.includes("/auth/v1/user")) {const t=opts.headers.Authorization;const who=t.endsWith(aToken)?"alice":t.endsWith(bToken)?"bob":"none";if(who==="none")return new Response("{}",{status:401});return Response.json({id:who,email:who+"@example.invalid",factors:[]});}
  if(url.includes("/rest/v1/exm_user"))return Response.json([{data:{role:url.includes("alice")?"admin":"user"}}]);
  return denyNetwork();
 }
}).exports;
const aa=compat.createClientFromRequest(req({},aToken));const bb=compat.createClientFromRequest(req({},bToken));
const [am,bm]=await Promise.all([aa.auth.me(),bb.auth.me()]);assert.equal(am.id,"alice");assert.equal(am.role,"admin");assert.equal(bm.id,"bob");assert.equal(bm.role,"user");pass("request-scoped identity under concurrency");
const guest=compat.createClientFromRequest(req({}));assert.equal(await guest.auth.me(),null);assert.equal((await aa.auth.me()).id,"alice");pass("guest cannot overwrite another request identity");
const server=fs.readFileSync("server.js","utf8");
const staffSrc=server.slice(server.indexOf("async function requireStaff("),server.indexOf("// Nazwa pliku z żądania"));
for(const [role,verified,aal,expected] of [["user",false,"aal1",403],["admin",true,"aal1",403],["admin",true,"aal2",200],["techniczna",true,"aal1",403],["techniczna",true,"aal2",200],["admin",false,"aal1",200]]){
 const f=vm.runInNewContext(staffSrc+"\nrequireStaff",{Buffer,AbortSignal,SUPABASE_URL:"https://example.invalid",ANON_KEY:"test",fetch:async()=>Response.json([{data:{role}}])});
 let result;await f({headers:{authorization:"Bearer "+token("staff",aal)},user:{email:"staff@example.invalid",factors:verified?[{status:"verified"}]:[]}}, {status(n){result=n;return this},json(){}},()=>result=200);
 assert.equal(result,expected);pass("staff route "+role+" "+verified+" "+aal);
}
let rpcCalls=[],mailCalls=[],logRows=[],rpcResult=fake,limit=true;
const baseStub={asServiceRole:{entities:{ClientError:{filter:async()=>[],create:async x=>logRows.push(x)}}},auth:{me:async()=>null}};
const textField=(body,key,{max=2000,required=true}={})=>{const v=body[key];if(v==null||String(v).trim()===""){if(required)throw Object.assign(Error("Brak pola"),{isValidation:true});return null;}if(String(v).length>max)throw Object.assign(Error("Za długie"),{isValidation:true});return String(v).trim();};
const stub={createClientFromRequest:()=>baseStub,textField,emailField:b=>textField(b,"email"),clientIp:()=>"test-ip",esc:x=>JSON.stringify(x),escStr:x=>JSON.stringify(x),rpc:async(_b,name,args)=>{rpcCalls.push({name,args});return rpcResult;},ipAllowed:async()=>limit,TOO_MANY:"Limit",runSql:async()=>[],waitUntil:p=>p,loadAppUrl:async()=>{},APP_URL:"https://example.invalid",sendMail:async(_b,m)=>mailCalls.push(m),adminTo:async()=>null,wrap:x=>x,escHtml:x=>x,POWROT_SALES_CLOSED_MESSAGE:"Closed",isPowrotSaleClosed:x=>x==="powrot-mentoring"};
const resolveStub=()=>new Proxy(stub,{get:(o,k)=>k in o?o[k]:(()=>{throw Error("Unexpected stub "+String(k));})});
const pow=load("supabase/functions/createPowrotApplication/index.ts",resolveStub).handler;
let res=await pow(req({full_name:"Audit",email:"audit@example.invalid",consent_adult:false}));assert.equal(res.status,400);assert.equal(rpcCalls.length,0);pass("adult declaration required");
res=await pow(req({full_name:"Audit",email:"audit@example.invalid",consent_adult:true,consent_nabor:true,situation:"Question",therapy_support:"SYNTHETIC_SECRET",phone:"123456",consent_paid:true}));assert.equal(res.status,200);assert.equal((await res.json()).id,undefined);
assert.deepEqual(JSON.parse(JSON.stringify(rpcCalls.at(-1))),{name:"exm_powrot_interest_submit",args:{p_name:"Audit",p_email:"audit@example.invalid",p_message:"Question",p_adult:true,p_notice:true}});pass("POWROT only minimal fields, no id returned");
await Promise.resolve();rpcResult=null;mailCalls=[];res=await pow(req({full_name:"Audit",email:"audit@example.invalid",consent_adult:true,consent_nabor:true}));assert.equal(res.status,200);assert.equal(mailCalls.length,0);pass("duplicate generic success without mail or overwrite");
limit=false;const old=rpcCalls.length;res=await pow(req({full_name:"Audit",email:"audit@example.invalid",consent_adult:true}));assert.equal(res.status,429);assert.equal(rpcCalls.length,old);pass("limited submission cannot insert");
limit=true;const logger=load("supabase/functions/clientError/index.ts",resolveStub).handler;
res=await logger(req({url:"https://exmortis.pl/register?potwierdz=SYNTHETIC_SECRET",message:"SYNTHETIC_SECRET",stack:"SYNTHETIC_SECRET",browser:"Test"}));assert.equal(res.status,200);assert.ok(!JSON.stringify(logRows).includes("SYNTHETIC_SECRET"));assert.equal(logRows[0].url,"/[private]");pass("server removes private URL, raw error message and stack");
const free=load("supabase/functions/orderFree/index.ts",resolveStub).handler;
res=await free(req({slug:"powrot-mentoring"}));assert.equal(res.status,409);pass("closed program rejected before mail/DNS validation");
for(const file of ["supabase/functions/_shared/rateLimit.ts","base44/shared/rateLimit.ts"]){
 let mode="ok";const r=load(file,()=>({rpc:async()=>{if(mode==="error")throw Error("db down");return mode==="ok";}})).exports;
 assert.equal(await r.ipAllowed({}, "test", "powrot", 5,3600000),true);
 mode="error";assert.equal(await r.ipAllowed({}, "test","powrot",5,3600000),false);
 assert.equal(await r.ipAllowed({}, "brak","powrot",5,3600000),false);
 mode="deny";assert.equal(await r.ipAllowed({}, "test","powrot",5,3600000),false);pass(file+" strict limit fail closed");
}
let spec={status:"opublikowany",course:{},modules:[],materials:[{key:"pdf",file_uri:"cf/private/test.pdf",title:"Test"}],workbook:{key:"W",cards:[]}};
let actor={email:"alice@example.invalid",role:"user"};let access={id:fake,user_email:actor.email,product_id:fake,product_type:"kurs",product_name:"Test"};
let lesson={id:"lesson",key:"L",product_id:fake,published:true,video_url:"https://example.invalid/v/test.mp4",videos:[{key:"V",url:"https://example.invalid/v/test.mp4"}]};
let sign=null,signCalls=0,settingError=false;
const courseStub={...stub,createClientFromRequest:()=>({auth:{me:async()=>actor},asServiceRole:{entities:{Access:{get:async()=>access},CourseLesson:{get:async()=>lesson,filter:async()=>[lesson]},LessonProgress:{filter:async()=>[]},ActiveStream:{filter:async()=>[],create:async()=>{}},PlaybackLog:{create:async()=>{}}},integrations:{Core:{CreateFileSignedUrl:async()=>{signCalls++;return{signed_url:"https://example.invalid/synthetic-signed"};}}}}}),getSetting:async()=>{if(settingError)throw Error("db");return spec;},readSpec:async()=>{if(settingError)throw Error("db");return spec;},isActive:a=>!a.revoked&&!a.expired,readLessons:async()=>[lesson],lessonVideos:l=>l.videos||[],libSettings:async()=>({video_domains:["example.invalid"]}),normalizeServerVideo:s=>s,normalizeVideo:()=>null,signServerVideo:async()=>sign,checkVideoAbuse:async()=>null,publicButtons:()=>[],buttonFile:()=>"cf/private/test.pdf",linkCards:(s,l)=>({lessons:l,workbook:s.workbook}),runSql:async()=>[]};
for(const file of ["supabase/functions/course/index.ts","supabase/functions/courseKit/index.ts","base44/functions/course/entry.ts"]){
 const f=load(file,()=>new Proxy(courseStub,{get:(o,k)=>k in o?o[k]:(()=>{throw Error("Unexpected "+String(k));})})).handler;
 const call=(action,extra={})=>f(req({action,access_id:fake,lesson_id:"lesson",video_key:"V",...extra}));
 spec={...spec,status:"szkic"};assert.equal((await call("play")).status,403);pass(file+" draft cannot play");
 spec={...spec,status:"opublikowany"};access.user_email="other@example.invalid";assert.equal((await call("play")).status,403);access.user_email=actor.email;pass(file+" foreign access refused");
 access.revoked=true;assert.equal((await call("play")).status,403);access.revoked=false;pass(file+" revoked access refused");
 lesson.archived=true;assert.equal((await call("play")).status,404);lesson.archived=false;lesson.published=false;assert.equal((await call("play")).status,404);lesson.published=true;pass(file+" unpublished/archived lesson refused");
 sign=null;assert.equal((await call("play")).status,502);pass(file+" protected video fails closed");
 sign={url:"https://example.invalid/signed",expires_in:300};res=await call("play");assert.equal(res.status,200);assert.equal((await res.json()).url,sign.url);pass(file+" signed video available");
 settingError=true;assert.equal((await call("play")).status,500);settingError=false;pass(file+" status lookup failure cannot play");
 if(file.includes("courseKit")){res=await call("material",{key:"pdf"});assert.equal(res.status,200);assert.equal(signCalls,1);pass("authorized material signed");}
}
const mem=new Map();
const localStorage={getItem:k=>mem.get(k)??null,setItem:(k,v)=>{mem.set(k,v);localStorage[k]=v;},removeItem:k=>{mem.delete(k);delete localStorage[k];}};
const store=load("src/components/account/kurs/workbookStore.js",()=>denyNetwork(),{localStorage}).exports;
store.writeCfg("alice","C",{mode:"local",wipeOnLogout:true});store.writeCfg("bob","C",{mode:"local",wipeOnLogout:true});
store.save("alice","C","W","1","local",{answers:{a:"ALICE"}});store.save("bob","C","W","1","local",{answers:{b:"BOB"}});
assert.equal(store.load("bob","C","W","1","local").answers.a,undefined);store.wipeOnLogout("alice");
assert.equal(Object.keys(store.load("alice","C","W","1","local").answers).length,0);assert.equal(store.load("bob","C","W","1","local").answers.b,"BOB");pass("logout wipes only selected account persistent answers");
store.save("bob","C","W","2","memory",{answers:{b:"MEMORY"}});assert.equal(mem.has(store.dataKey("bob","C","W","2")),false);store.wipeOnLogout("bob");assert.equal(Object.keys(store.load("bob","C","W","2","memory").answers).length,0);pass("memory mode not persisted");
let consent={analytics:true,marketing:true};const loc={pathname:"/",href:"https://example.invalid/"};const events=[];const window={location:loc,fbq:(...x)=>events.push(x),gtag:(...x)=>events.push(x)};const document={createElement:()=>({}),head:{appendChild:()=>{}},title:"Test"};
const tracking=load("src/lib/track.js",()=>({readConsent:()=>consent,countEvent:()=>{}}),{window,document}).exports;
tracking.setTrackSettings({wlaczony:true,pixel_id:"test",ga4_id:"test"});tracking.applyConsent();
loc.pathname="/cisza";tracking.setTrackingQuiet(true);assert.equal(window["ga-disable-test"],true);
consent={analytics:false,marketing:false};loc.pathname="/";tracking.setTrackingQuiet(false);assert.equal(window["ga-disable-test"],true);assert.equal(events.filter(x=>x[0]==="consent"&&x[1]==="grant").length,0);pass("leaving CISZA cannot restore revoked consent");
console.log("TOTAL",passed,"checks passed; all requests synthetic, no live database/mail/payments.");
