// Browser regression against the built application and synthetic API only.
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const {chromium}=require(process.env.EMS_PLAYWRIGHT_MODULE||'playwright-core');
const root=path.resolve(__dirname,'../dist');
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon'};
const upcoming=[
 {employeeId:'maya',employeeName:'Maya Nair',branchName:'Muscat',date:'2027-01-02',dayOffset:1},
 {employeeId:'arun',employeeName:'Arun Kumar',branchName:'Kochi',date:'2027-01-02',dayOffset:1},
 {employeeId:'maya',employeeName:'Maya Nair',branchName:'Muscat',date:'2027-01-03',dayOffset:2},
];
const notification={_id:'notice',type:'leave_upcoming',title:'Upcoming leave',message:'Maya Nair is on approved leave on 2 Jan 2027.',isRead:false,createdAt:new Date().toISOString()};
const meta={items:[],total:0,totalPages:1,page:1,limit:10};
let passed=0;
async function check(name,fn){await fn();console.log('PASS:',name);passed++;}
async function contextFor(browser,{admin,rows,notices=[],width=1440}){
 const me={id:admin?'admin':'manager',firstName:admin?'Admin':'Manager',email:'test@example.test',isAdmin:admin,permissionKeys:[]};
 const state={rows,notices:[...notices],reads:0};
 const context=await browser.newContext({viewport:{width,height:900}});
 await context.addInitScript(user=>{
  localStorage.setItem('ems_access_token','synthetic-token');localStorage.setItem('ems_refresh_token','synthetic-refresh');localStorage.setItem('ems_employee',JSON.stringify(user));
 },me);
 const page=await context.newPage(),errors=[];page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());if(url.hostname!=='ems-leave.test')return route.abort();
  if(url.pathname.startsWith('/api/v1/')){
   const endpoint=url.pathname.slice('/api/v1'.length);
   const send=(data,metadata)=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:true,data,...(metadata?{meta:metadata}:{})})});
   if(endpoint==='/auth/me')return send(me);
   if(endpoint==='/dashboard/admin')return send({totalEmployees:3,presentEmployees:2,employeesOnLeaveToday:1,pendingLeaveRequests:0,activeProjects:0,upcomingEvents:[]});
   if(endpoint==='/dashboard/me')return send({myTaskCount:1,myPendingLeaveRequests:0});
   if(endpoint==='/dashboard/upcoming-leave'){state.reads++;return send(state.rows);}
   if(endpoint==='/notifications')return send(state.notices.filter(n=>!n.isRead));
   if(endpoint==='/notifications/notice/read'){state.notices=state.notices.map(n=>({...n,isRead:true}));return send(state.notices[0]);}
   if(endpoint==='/settings')return send({companyName:'Test EMS',themeColor:'#4338ca'});
   if(['/tasks','/employees','/projects'].includes(endpoint))return send([],meta);
   return send([]);
  }
  const rel=url.pathname.startsWith('/assets/')?url.pathname.slice(1):['/favicon.ico','/favicon.svg'].includes(url.pathname)?url.pathname.slice(1):'index.html';
  const target=path.join(root,rel);if(!fs.existsSync(target))return route.fulfill({status:404,body:'Not found'});
  return route.fulfill({path:target,contentType:mime[path.extname(target)]||'application/octet-stream'});
 });
 await Promise.all([page.waitForResponse(r=>r.url().includes('/dashboard/upcoming-leave')),page.goto('http://ems-leave.test/dashboard')]);
 await page.getByText(admin?'Organization overview':'My workspace',{exact:true}).waitFor();
 return{context,page,state,errors};
}
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.EMS_CHROMIUM_EXECUTABLE?{executablePath:process.env.EMS_CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
 try{
  const admin=await contextFor(browser,{admin:true,rows:upcoming,notices:[notification]});
  const a=admin.page,section=page=>page.getByRole('region',{name:'Upcoming leave',exact:true});
  await check('Admin dashboard groups approved people by tomorrow and following day with actual dates',async()=>{
   const s=section(a);await s.waitFor();assert.ok(await s.getByRole('heading',{name:'Tomorrow',exact:true}).isVisible());
   assert.ok(await s.getByRole('heading',{name:'Day after tomorrow',exact:true}).isVisible());
   assert.equal(await s.getByText('Maya Nair',{exact:true}).count(),2);
   assert.equal(await s.getByText('Arun Kumar',{exact:true}).count(),1);
   assert.ok(await s.getByText('2 people on leave',{exact:true}).isVisible());assert.ok(await s.getByText('1 person on leave',{exact:true}).isVisible());
   assert.ok(await s.getByText('Muscat',{exact:true}).first().isVisible());
   if(process.env.EMS_LEAVE_SCREENSHOT)await s.screenshot({path:process.env.EMS_LEAVE_SCREENSHOT});
  });
  await check('Upcoming leave notification appears in the existing bell, and can be marked read',async()=>{
   await a.getByRole('button',{name:'Notifications',exact:true}).click();
   await a.getByText(notification.message,{exact:true}).waitFor();
   // Clicking a notification marks it read and removes it from the unread list.
   await a.getByText(notification.message,{exact:true}).click();
   await a.getByText(notification.message,{exact:true}).waitFor({state:'detached'});
   assert.equal(admin.state.notices[0].isRead,true);
  });
  await check('Dashboard section is removed when an empty result is fetched',async()=>{
   admin.state.rows=[];await Promise.all([a.waitForResponse(r=>r.url().includes('/dashboard/upcoming-leave')),a.reload()]);await a.getByText('Organization overview',{exact:true}).waitFor();
   assert.equal(await section(a).count(),0);
  });
  assert.deepEqual(admin.errors,[]);await admin.context.close();
  const manager=await contextFor(browser,{admin:false,rows:[upcoming[0]],width:390});
  await check('Manager dashboard renders only backend-scoped rows and only nonempty days; mobile fits',async()=>{
   const s=section(manager.page);await s.waitFor();assert.ok(await s.getByText('Maya Nair',{exact:true}).isVisible());assert.equal(await s.getByText('Arun Kumar',{exact:true}).count(),0);
   assert.equal(await s.getByRole('heading',{name:'Day after tomorrow',exact:true}).count(),0);
   const sizes=await manager.page.evaluate(()=>({scroll:document.documentElement.scrollWidth,view:innerWidth}));
   assert.ok(sizes.scroll<=sizes.view+1,JSON.stringify(sizes));
  });
  assert.deepEqual(manager.errors,[]);await manager.context.close();
  const empty=await contextFor(browser,{admin:false,rows:[]});
  await check('Ordinary employee or empty team has no upcoming-leave section or placeholder',async()=>{
   await empty.page.waitForFunction(()=>document.querySelector('main')!==null);
   assert.ok(empty.state.reads>0);assert.equal(await section(empty.page).count(),0);
  });
  assert.deepEqual(empty.errors,[]);await empty.context.close();
  console.log('All '+passed+' upcoming leave browser checks passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
