// Browser smoke test using a completely synthetic, intercepted API. Never calls real EMS.
// Run after npm run build; install playwright-core separately or set EMS_PLAYWRIGHT_MODULE.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.EMS_PLAYWRIGHT_MODULE || 'playwright-core');
const root = path.resolve(__dirname, '../dist');
const screenshotDir = process.env.EMS_UI_SCREENSHOT_DIR;
const person = (id, firstName, lastName) => ({_id:id,firstName,lastName,email:id+'@example.test'});
const maya=person('maya','Maya','Nair'),arun=person('arun','Arun','Kumar'),rahul=person('rahul','Rahul','Das'),devika=person('devika','Devika','Menon'),nisha=person('nisha','Nisha','Thomas'),boss=person('admin','Admin','Review');
const p={_id:'project',name:'Website redesign',clientCompany:'company'};
const mkTask=(id,title,assignees,creator,status='in_progress')=>({_id:id,title,project:p,assignees,createdBy:creator,status,priority:'medium',createdAt:'2026-11-20T08:00:00Z',totalWorkedSeconds:9300});
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon','.woff2':'font/woff2'};
const employee=(ref,isAdmin)=>({id:ref._id,firstName:ref.firstName,lastName:ref.lastName,email:ref.email,isAdmin,permissionKeys:isAdmin?[]:['tasks:view_assigned','tasks:create','projects:view_assigned']});
const pageMeta=(items,summary)=>({items,total:items.length,page:1,limit:10,totalPages:1,...(summary?{summary}:{})});
let passed=0;
async function check(name,fn){await fn();passed++;console.log('PASS:',name);}
async function contextFor(browser,which,width=1600,height=1000){
 const isAdmin=which==='admin',me=employee(isAdmin?boss:maya,isAdmin);
 const tasks=isAdmin?[mkTask('t1','Website contact page',[maya,arun,rahul,devika],maya),mkTask('t2','Homepage updates',[nisha],nisha,'on_hold'),mkTask('t3','Admin own task',[boss],boss)]:[mkTask('t1','Website contact page',[maya,arun,rahul,devika],maya),mkTask('t2','Homepage updates',[maya],maya,'on_hold')];
 if(!isAdmin) tasks.forEach(t=>delete t.totalWorkedSeconds);
 tasks[1].totalWorkedSeconds=isAdmin?2700:undefined;
 let running=isAdmin?null:{taskId:'t1',startTime:new Date(Date.now()-5000).toISOString(),completedSeconds:1800};
 let totals={t1:1800,t2:2700,t3:0};
 const sessions=[{_id:'auto',task:tasks[0],employee:maya,entryType:'automatic',startTime:'2026-11-20T08:00:00Z',endTime:'2026-11-20T08:30:00Z',durationSeconds:1800,endReason:'manual_pause',createdAt:'2026-11-20T08:30:00Z'}];
 const context=await browser.newContext({viewport:{width,height},colorScheme:'light'});
 await context.addInitScript(user=>{
  localStorage.setItem('ems_access_token','synthetic-test-token');localStorage.setItem('ems_refresh_token','synthetic-refresh-token');localStorage.setItem('ems_employee',JSON.stringify(user));
 },me);
 const page=await context.newPage();const pageErrors=[];page.on('pageerror',e=>pageErrors.push(e.message));
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.hostname!=='ems-ui.test')return route.abort();
  if(url.pathname.startsWith('/api/v1/')){
    const endpoint=url.pathname.slice('/api/v1'.length);
    const send=(data,meta,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify({success:status<400,data,...(meta?{meta}:{}),message:'Synthetic response'})});
    if(endpoint==='/auth/me')return send(me);
    if(endpoint==='/tasks/filter-options')return send({projects:[p],companies:[{_id:'company',companyName:'Example company'}]});
    if(endpoint==='/tasks/summary')return send({total:tasks.length,todo:0,progress:tasks.length-1,hold:1,pending:0,completed:0,cancelled:0,reopened:0});
    if(endpoint==='/tasks')return send(tasks,pageMeta(tasks));
    if(endpoint==='/tasks/timer/current')return send(running);
    const total=endpoint.match(/^\/tasks\/([^/]+)\/timer\/total\/[^/]+$/);
    if(total)return send({totalSeconds:totals[total[1]]??0});
    const timer=endpoint.match(/^\/tasks\/([^/]+)\/timer\/(start|pause)$/);
    if(timer){const [_,taskId,action]=timer;if(action==='pause'&&running?.taskId===taskId){const seconds=Math.max(0,Math.floor((Date.now()-new Date(running.startTime).getTime())/1000));totals[taskId]=(totals[taskId]??0)+seconds;sessions.unshift({_id:'live',task:tasks.find(t=>t._id===taskId),employee:maya,entryType:'automatic',startTime:running.startTime,endTime:new Date().toISOString(),durationSeconds:seconds,endReason:'manual_pause'});running=null;}else if(action==='start'){running={taskId,startTime:new Date().toISOString(),completedSeconds:totals[taskId]??0};}return send(null);}
    if(endpoint==='/work-time/manual/me'){
      const input=req.postDataJSON(),seconds=Math.round((new Date(input.endTime)-new Date(input.startTime))/1000);
      totals[input.taskId]=(totals[input.taskId]??0)+seconds;sessions.unshift({_id:'manual',task:tasks.find(t=>t._id===input.taskId),employee:maya,entryType:'manual',startTime:input.startTime,endTime:input.endTime,durationSeconds:seconds,manualReason:input.reason,endReason:'manual_entry'});return send(sessions[0],undefined,201);
    }
    if(endpoint==='/work-time/me'||endpoint==='/work-time'){
      const taskId=url.searchParams.get('task');const result=sessions.filter(s=>!taskId||s.task._id===taskId);
      return send(result,pageMeta(result,{totalSeconds:result.reduce((n,s)=>n+s.durationSeconds,0),sessionCount:result.length,manualSessions:result.filter(s=>s.entryType==='manual').length,runningSessions:0}));
    }
    if(endpoint==='/employees')return send([maya,arun],pageMeta([maya,arun]));
    if(endpoint==='/projects')return send([p],pageMeta([p]));
    if(endpoint.includes('settings'))return send({companyName:'EMS test',themeColor:'#4338ca'});
    return send([]);
  }
  const relative=url.pathname.startsWith('/assets/')?url.pathname.slice(1):['/favicon.ico','/logo.svg'].includes(url.pathname)?url.pathname.slice(1):'index.html';
  const target=path.join(root,relative);
  if(!fs.existsSync(target))return route.fulfill({status:404,body:'Not found'});
  return route.fulfill({path:target,contentType:mime[path.extname(target)]||'application/octet-stream'});
 });
 await page.goto('http://ems-ui.test/tasks');await page.getByRole('heading',{name:'Website contact page'}).waitFor({timeout:15000});
 return {context,page,pageErrors,totals,sessions};
}
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.EMS_CHROMIUM_EXECUTABLE?{executablePath:process.env.EMS_CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const admin=await contextFor(browser,'admin');const page=admin.page;
  const top=page.locator('article.ems-task-card').first(),self=page.locator('article.ems-task-card').nth(2);
  await check('Admin sees assignee full names and employee-created task creator',async()=>{
   assert.ok(await top.getByText('Maya Nair',{exact:true}).count()>=1);
   assert.ok(await top.getByText('Arun Kumar',{exact:true}).first().isVisible());
   assert.ok((await top.textContent()).includes('Created by: Maya Nair'));
   assert.ok((await top.textContent()).includes('02h 35m'));
   assert.equal(await top.getByRole('button',{name:'Start task timer'}).count(),0);
   assert.equal(await self.getByRole('button',{name:'Start task timer'}).count(),1);
  });
  await check('Admin assignee overflow opens all names and closes by Escape',async()=>{
   const menu=top.locator('details');
   await top.getByText('+2 more',{exact:true}).click();
   assert.equal(await menu.locator('li').count(),4);assert.ok(await menu.getByText('Rahul Das',{exact:true}).isVisible());
   if(screenshotDir) await page.screenshot({path:path.join(screenshotDir,'EMS_Admin_Task_UI.png'),fullPage:true});
   await menu.locator('summary').press('Escape');assert.equal(await menu.getAttribute('open'),null);
  });
  await check('Admin work history is task-filtered',async()=>{await top.getByRole('button',{name:'View work history'}).click();await page.waitForURL('**/work-time?task=t1');});
  assert.deepEqual(admin.pageErrors,[]);await admin.context.close();

  const staff=await contextFor(browser,'employee');const ep=staff.page;
  const t1=ep.locator('article.ems-task-card').first(),t2=ep.locator('article.ems-task-card').nth(1);
  await check('Employee sees personal combined timer, manual/history controls, and disabled second Start',async()=>{
   await t1.getByRole('button',{name:'Pause task timer'}).waitFor();
   assert.equal(await t1.getByRole('timer').count(),1);assert.ok((await t1.getByRole('timer').innerText()).startsWith('00:30:'));
   assert.ok(await t2.getByRole('button',{name:'Start task timer'}).isDisabled());
   assert.equal(await ep.getByText('Team work time',{exact:true}).count(),0);
   if(screenshotDir)await ep.screenshot({path:path.join(screenshotDir,'EMS_Employee_Task_UI.png'),fullPage:true});
  });
  await check('Pause, add manual time, and refresh combined total',async()=>{
   await t1.getByRole('button',{name:'Pause task timer'}).click();
   await t1.getByRole('button',{name:'Start task timer'}).waitFor();
   await t1.getByRole('button',{name:'Add manual time',exact:true}).click();
   await ep.locator('#manual-start').fill('2026-11-19T08:00');
   await ep.locator('#manual-end').fill('2026-11-19T08:15');
   await ep.locator('#manual-reason').fill('Forgot to start the timer');
   assert.ok(await ep.getByText('15m 0s',{exact:true}).isVisible());
   if(screenshotDir)await ep.screenshot({path:path.join(screenshotDir,'EMS_Manual_Time_UI.png'),fullPage:true});
   await ep.getByRole('button',{name:'Save time'}).click();
   await ep.locator('#manual-start').waitFor({state:'detached'});
   await ep.waitForFunction(expected=>document.querySelector('article.ems-task-card [role="timer"]')?.textContent===expected,[Math.floor(staff.totals.t1/3600),Math.floor(staff.totals.t1%3600/60),staff.totals.t1%60].map(n=>String(n).padStart(2,'0')).join(':'));
   assert.equal(staff.sessions.filter(s=>s.entryType==='manual').length,1);
  });
  await check('Employee History shows automatic and manual entries separately',async()=>{
   await t1.getByRole('button',{name:'History',exact:true}).click();
   await ep.getByText('Forgot to start the timer',{exact:true}).waitFor();
   assert.ok(await ep.getByRole('tab',{name:'History'}).getAttribute('aria-selected')==='true');
   assert.ok((await ep.getByText('Manual',{exact:true}).count())>=2);
   assert.ok((await ep.getByText('Automatic',{exact:true}).count())>=2);
   await ep.getByRole('button',{name:'Close',exact:true}).click();
  });
  assert.deepEqual(staff.pageErrors,[]);await staff.context.close();

  const mobile=await contextFor(browser,'admin',390,844);
  await check('Task cards fit a 390px mobile viewport without horizontal overflow',async()=>{
   const sizes=await mobile.page.evaluate(()=>({scroll:document.documentElement.scrollWidth,view:window.innerWidth}));
   assert.ok(sizes.scroll<=sizes.view+1,JSON.stringify(sizes));
   await mobile.page.locator('article.ems-task-card').first().getByText('+2 more',{exact:true}).click();
   assert.ok(await mobile.page.getByText('Devika Menon',{exact:true}).isVisible());
  });
  assert.deepEqual(mobile.pageErrors,[]);await mobile.context.close();
  console.log('All '+passed+' task UI browser smoke checks passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
