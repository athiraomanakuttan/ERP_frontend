// Browser regression for empty and legacy work-time responses. Synthetic API only.
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const {chromium}=require(process.env.EMS_PLAYWRIGHT_MODULE||'playwright-core');
const root=path.resolve(__dirname,'../dist');
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon'};
const zero={totalSeconds:0,sessionCount:0,manualSessions:0,runningSessions:0};
const person={_id:'employee',firstName:'Test',lastName:'Employee',email:'test@example.test'};
const project={_id:'project',name:'Test project'};
const task={_id:'task',title:'Test task',project,assignees:[person]};
const row={_id:'session',task,employee:person,startTime:'2026-12-29T08:00:00Z',endTime:'2026-12-29T08:30:00Z',durationSeconds:1800,entryType:'automatic',endReason:'manual_pause',createdAt:'2026-12-29T08:30:00Z'};
const meta=(items,summary=zero)=>({items,total:items.length,totalPages:1,page:1,limit:15,summary});
let passed=0;
async function check(name,fn){await fn();console.log('PASS:',name);passed++;}
async function setup(browser,{mode='empty',url='/work-time',admin=true,scoped=false}={}){
 const me={id:admin?'admin':'manager',firstName:'Test',email:'test@example.test',isAdmin:admin,permissionKeys:scoped?['projects:view_assigned','tasks:view_assigned']:[]};
 const state={mode,read:0,params:[]};
 const context=await browser.newContext({viewport:{width:1440,height:900}});
 await context.addInitScript(user=>{
  localStorage.setItem('ems_access_token','synthetic-token');localStorage.setItem('ems_refresh_token','synthetic-refresh');localStorage.setItem('ems_employee',JSON.stringify(user));
 },me);
 const page=await context.newPage(),errors=[];page.setDefaultTimeout(8000);page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());if(u.hostname!=='ems-work-time.test')return route.abort();
  if(u.pathname.startsWith('/api/v1/')){
   const endpoint=u.pathname.slice('/api/v1'.length);
   const send=(data,metadata,status=200,message='Synthetic response')=>route.fulfill({status,contentType:'application/json',body:JSON.stringify({success:status<400,data,...(metadata!==undefined?{meta:metadata}:{}),message})});
   if(endpoint==='/auth/me')return send(me);
   if(endpoint==='/settings')return send({companyName:'Test EMS',themeColor:'#4338ca'});
   if(endpoint==='/work-time'){
    state.read++;state.params.push(Object.fromEntries(u.searchParams));
    if(state.mode==='error')return send(null,undefined,500,'Unable to load work sessions');
    if(state.mode==='legacy-empty')return send([],null);
    if(state.mode==='malformed')return send(null,{items:{}});
    if(state.mode==='orphan'){const items=[{...row,employee:null,task:null}];return send(items,meta(items,{totalSeconds:1800,sessionCount:1,manualSessions:0,runningSessions:0}));}
    if(state.mode==='populated'){return send([row],meta([row],{totalSeconds:1800,sessionCount:1,manualSessions:0,runningSessions:0}));}
    return send([],meta([]));
   }
   if(endpoint==='/employees')return send([],meta([]));
   if(endpoint==='/projects')return send(scoped?[project]:[],meta(scoped?[project]:[]));
   if(endpoint==='/tasks')return send([],meta([]));
   return send([]);
  }
  const rel=u.pathname.startsWith('/assets/')?u.pathname.slice(1):['/favicon.ico','/favicon.svg'].includes(u.pathname)?u.pathname.slice(1):'index.html';
  const target=path.join(root,rel);if(!fs.existsSync(target))return route.fulfill({status:404,body:'Not found'});
  return route.fulfill({path:target,contentType:mime[path.extname(target)]||'application/octet-stream'});
 });
 await page.goto('http://ems-work-time.test'+url);
 return{context,page,state,errors};
}
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.EMS_CHROMIUM_EXECUTABLE?{executablePath:process.env.EMS_CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  if(process.env.EMS_WORK_TIME_BASELINE==='1'){
   for(const cfg of [{mode:'empty'},{mode:'orphan'},{url:'/work-time?from=not-a-date'},{mode:'error'}]){
    const t=await setup(browser,cfg);await t.page.waitForTimeout(2200);
    console.log('BASELINE',JSON.stringify(cfg),'page errors:',JSON.stringify(t.errors),'visible text:',(await t.page.locator('body').innerText()).slice(-350));
    await t.context.close();
   }
   return;
  }
  const empty=await setup(browser);
  await check('Correctly empty response renders zero summary, empty message and admin action',async()=>{
   const p=empty.page;await p.getByRole('heading',{name:'No work time recorded yet'}).waitFor();
   assert.ok(await p.getByText('00:00:00',{exact:true}).isVisible());assert.ok(await p.getByRole('button',{name:'Add Manual Work Time'}).isVisible());
   assert.equal(await p.getByRole('button',{name:'Next page'}).count(),0);
   if(process.env.EMS_WORK_TIME_SCREENSHOT)await p.screenshot({path:process.env.EMS_WORK_TIME_SCREENSHOT});
  });
  await check('Admin manual-entry dialog explains no tasks and prevents saving',async()=>{
   await empty.page.getByRole('button',{name:'Add Manual Work Time'}).click();
   const d=empty.page.getByRole('dialog',{name:'Add Manual Work Time'});await d.getByText(/No tasks are available/).waitFor();
   assert.ok(await d.getByRole('button',{name:'Save Work Time'}).isDisabled());
  });
  assert.deepEqual(empty.errors,[]);await empty.context.close();
  const filtered=await setup(browser,{url:'/work-time?entryType=manual'});
  await check('Filtered empty result offers clear filters without changing the route',async()=>{
   await filtered.page.getByRole('heading',{name:'No work sessions match the selected filters'}).waitFor();
   await filtered.page.getByRole('button',{name:'Clear filters',exact:true}).first().click();
   await filtered.page.getByRole('heading',{name:'No work time recorded yet'}).waitFor();
  });
  assert.deepEqual(filtered.errors,[]);await filtered.context.close();
  const legacy=await setup(browser,{mode:'legacy-empty'});
  await check('Legacy explicit empty array without pagination metadata still renders zero records',async()=>{
   await legacy.page.getByRole('heading',{name:'No work time recorded yet'}).waitFor();assert.ok(await legacy.page.getByText('00:00:00',{exact:true}).isVisible());
  });
  assert.deepEqual(legacy.errors,[]);await legacy.context.close();
  const orphan=await setup(browser,{mode:'orphan'});
  await check('Historical records with missing employee/task references render without crashing',async()=>{
   await orphan.page.getByText('Unavailable employee',{exact:true}).waitFor();assert.ok(await orphan.page.getByText('Unavailable task',{exact:true}).isVisible());
   assert.ok(await orphan.page.getByText('00:30:00',{exact:true}).first().isVisible());
  });
  assert.deepEqual(orphan.errors,[]);await orphan.context.close();
  const invalid=await setup(browser,{url:'/work-time?from=not-a-date'});
  await check('Invalid date in a URL is explained without crashing or requesting invalid data',async()=>{
   await invalid.page.getByText(/Enter valid dates/).waitFor();assert.equal(invalid.state.read,0);
   await invalid.page.getByRole('button',{name:'Clear filters',exact:true}).first().click();
   await invalid.page.getByRole('heading',{name:'No work time recorded yet'}).waitFor();
  });
  assert.deepEqual(invalid.errors,[]);await invalid.context.close();
  const broken=await setup(browser,{mode:'error'});
  await check('Server error is distinct from empty data and Retry recovers to recorded rows',async()=>{
   await broken.page.getByRole('heading',{name:'Could not load work time'}).waitFor({timeout:12000});
   assert.equal(await broken.page.getByRole('heading',{name:'No work time recorded yet'}).count(),0);
   broken.state.mode='populated';await broken.page.getByRole('button',{name:'Retry',exact:true}).click();
   await broken.page.getByText('Test task',{exact:true}).waitFor();assert.ok(await broken.page.getByText('Test Employee',{exact:true}).isVisible());
  });
  assert.deepEqual(broken.errors,[]);await broken.context.close();
  const malformed=await setup(browser,{mode:'malformed'});
  await check('Malformed response shows error, not white screen or misleading empty result',async()=>{
   await malformed.page.getByRole('heading',{name:'Could not load work time'}).waitFor({timeout:12000});assert.equal(await malformed.page.getByRole('heading',{name:'No work time recorded yet'}).count(),0);
  });
  assert.deepEqual(malformed.errors,[]);await malformed.context.close();
  const scoped=await setup(browser,{admin:false,scoped:true,url:'/work-time?project=project&entryType=manual'});
  await check('Scoped manager clear filters preserves required project scope',async()=>{
   await scoped.page.getByRole('heading',{name:'No work sessions match the selected filters'}).waitFor();
   await scoped.page.getByRole('button',{name:'Clear filters',exact:true}).first().click();
   await scoped.page.waitForFunction(()=>document.querySelector('main')?.textContent?.includes('Work Time'));
   assert.ok(scoped.state.params.every(p=>p.project==='project'));
   assert.equal(await scoped.page.getByRole('button',{name:'Add Manual Work Time'}).count(),0);
  });assert.deepEqual(scoped.errors,[]);await scoped.context.close();
  console.log('All '+passed+' work time browser regression checks passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
