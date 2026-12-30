// Actual production browser bundle, synthetic API only.
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.env.EMS_PLAYWRIGHT_MODULE||'playwright-core');
const root=path.resolve(__dirname,'../dist');
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon'};
const meta=items=>({items,total:items.length,page:1,limit:100,totalPages:1});
const self={_id:'self',firstName:'Maya',lastName:'Kumar',email:'maya@example.test'};
const other={_id:'other',firstName:'Other',lastName:'Person',email:'other@example.test'};
const company={_id:'company',companyName:'Test company',status:'active'};
async function run(browser,canAssign,employeeView,adminMode=false) {
 const user=adminMode?{id:'admin',firstName:'Test',lastName:'Admin',email:'admin@example.test',isAdmin:true,permissionKeys:[]}:{id:self._id,...self,isAdmin:false,permissionKeys:['projects:view_assigned','projects:create','tasks:view_assigned','tasks:create',...(canAssign?['projects:assign','tasks:assign']:[]),...(employeeView?['employees:view_assigned']:[])]};
 const projects=[{_id:'own',name:'My project',createdBy:self,clientCompany:company,status:'active',priority:'medium',teamMembers:[],createdAt:'2026-12-30'},{_id:'other',name:'Other project',createdBy:other,clientCompany:company,status:'active',priority:'medium',teamMembers:[other,self],createdAt:'2026-12-30'}];
 const context=await browser.newContext({viewport:{width:1440,height:900}});
 await context.addInitScript(user=>{localStorage.setItem('ems_access_token','synthetic-token');localStorage.setItem('ems_refresh_token','synthetic-refresh');localStorage.setItem('ems_employee',JSON.stringify(user));},user);
 const page=await context.newPage();page.setDefaultTimeout(12000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const taskRequests=[];let searches=0,joins=0;
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.hostname!=='ems-self.test')return route.abort();
  if(url.pathname.startsWith('/api/v1/')){
   const endpoint=url.pathname.slice('/api/v1'.length),method=req.method();
   const send=(data,metadata,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify({success:status<400,data,...(metadata?{meta:metadata}:{}),message:'Test'})});
   if(method==='GET'){
    if(endpoint==='/auth/me')return send(user);
    if(endpoint==='/projects')return send(projects,meta(projects));
    if(endpoint==='/projects/filter-options/client-companies')return send([company]);
    if(endpoint==='/employees/search'){
     searches++;assert.equal(url.searchParams.get('excludeAdmins'),'true');
     if(adminMode) {
       const q=url.searchParams.get('q')||'';
       // Stale/old-server results still must not expose the logged-in admin or other admins.
       return send(q.toLowerCase().includes('admin')?[{_id:'admin',...user},{_id:'another-admin',firstName:'Other',lastName:'Admin',email:'other-admin@example.test',isAdmin:true}]:[self]);
     }
     return send([]);
    }
    if(endpoint==='/tasks')return send([],meta([]));
    if(endpoint==='/tasks/summary')return send({total:0,todo:0,progress:0,hold:0,pending:0,completed:0,cancelled:0,reopened:0});
    if(endpoint==='/tasks/filter-options')return send({projects,companies:[company]});
    if(endpoint==='/tasks/timer/current')return send(null);
    if(endpoint.includes('settings'))return send({companyName:'Test EMS',themeColor:'#4338ca'});
    return send([]);
   }
   if(method==='POST'&&endpoint==='/projects/own/team-members'){
    assert.deepEqual(req.postDataJSON(),{employeeId:'self'});
    joins++;projects[0].teamMembers=[self];return send(projects[0]);
   }
   if(method==='POST'&&endpoint==='/tasks'){
    taskRequests.push(req.postDataJSON());
    return send({_id:'task',...taskRequests[0],status:'todo'});
   }
   return send(null);
  }
  const relative=url.pathname.startsWith('/assets/')?url.pathname.slice(1):url.pathname==='/favicon.ico'?'favicon.ico':'index.html';
  const target=path.join(root,relative);
  return fs.existsSync(target)?route.fulfill({path:target,contentType:mime[path.extname(target)]||'application/octet-stream'}):route.fulfill({status:404,body:'Not found'});
 });
 try {
  await page.goto('http://ems-self.test/projects');
  const own=page.getByRole('row').filter({hasText:'My project'});
  await own.getByRole('button',{name:'Team'}).click();
  const dlg=page.getByRole('dialog',{name:'Team — My project'});
  await dlg.getByText('No team members yet.').waitFor();
  if(!canAssign)assert.equal(await page.getByRole('row').filter({hasText:'Other project'}).getByRole('button',{name:'Team'}).count(),0);
  if(adminMode){
   assert.equal(await dlg.getByRole('button',{name:'Add myself'}).count(),0);
   const input=dlg.getByPlaceholder('Type at least 2 characters to search…');
   await input.fill('admin');
   await dlg.getByText('No matches',{exact:true}).waitFor();
   assert.equal(await dlg.getByRole('button',{name:/Admin.*example.test/}).count(),0);
   await input.fill('Maya');
   await dlg.getByRole('button',{name:/Maya Kumar/}).click();
  } else if(employeeView){
   await dlg.getByPlaceholder('Type at least 2 characters to search…').fill('maya kumar');
   await dlg.getByRole('button',{name:/Maya Kumar.*You/}).click();
  } else await dlg.getByRole('button',{name:'Add myself'}).click();
  await dlg.getByText('Current members (1)').waitFor();
  await dlg.getByText(/Maya Kumar/).waitFor();
  assert.equal(joins,1);
  assert.equal(await dlg.getByRole('button',{name:'Add myself'}).count(),0);
  if(!employeeView)assert.equal(searches,0);
  await dlg.getByRole('button',{name:'Done'}).click();
  if(adminMode){assert.deepEqual(errors,[]);console.log('PASS admin cannot add self or see administrator search results; ordinary employee assignment succeeds');return;}
  await page.goto('http://ems-self.test/tasks');
  await page.getByRole('button',{name:'Create Task'}).click();
  const task=page.getByRole('dialog',{name:'Add Task'});
  await task.getByLabel('Title').fill('My first task');
  await task.locator('select#project').selectOption('own');
  await task.getByLabel('Maya Kumar').check();
  await task.getByRole('button',{name:'Create Task'}).click();
  await task.waitFor({state:'hidden'});
  assert.equal(taskRequests.length,1);assert.deepEqual(taskRequests[0].assignees,['self']);assert.equal(taskRequests[0].project,'own');
  assert.deepEqual(errors,[]);
  console.log('PASS',canAssign?'scoped employee search includes self':'creator can add self without broader permission','and creates a self-assigned task');
 } finally {await context.close();}
}
(async()=>{const browser=await chromium.launch({headless:true,executablePath:process.env.EMS_CHROMIUM_EXECUTABLE||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});try{await run(browser,true,true);await run(browser,false,false);await run(browser,true,true,true);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1});
