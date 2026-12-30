// Production-bundle browser tests with synthetic API routes only. No live data.
// Run npm run build, then node tests/confirm-dialog.smoke.cjs (playwright-core).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require(process.env.EMS_PLAYWRIGHT_MODULE || 'playwright-core');
const root = path.resolve(__dirname, '../dist');
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const mime = {'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon'};
const me = {id:'admin',firstName:'Test',lastName:'Admin',email:'admin@example.test',isAdmin:true,permissionKeys:[]};
const mkBranch = (_id,name) => ({_id,name,timezone:'Asia/Muscat',workingStartTime:'08:00',workingEndTime:'17:00',workingDays:[]});
const mkInvoice = (_id, status) => ({_id,invoiceNumber:'INV-'+_id,customer:'customer',customerName:'Test customer',subject:'Test website',currency:'OMR',status,vatPercent:5,grandTotal:100,amountPaid:0,balanceDue:100,createdAt:'2026-12-01',invoiceDate:'2026-12-01',dueDate:'2027-01-01'});
const member = {_id:'person',firstName:'Test',lastName:'Member',email:'member@example.test'};
const project = {_id:'project',name:'Test project',clientCompany:'company',status:'active',priority:'medium',teamMembers:[member]};
const mkTask = (_id,title)=>({_id,title,project:{_id:'project',name:'Test project',clientCompany:'company'},assignees:[member],createdBy:member,status:'todo',priority:'medium',createdAt:'2026-12-01',totalWorkedSeconds:0});
const meta = items => ({items,total:items.length,page:1,limit:20,totalPages:1});
let passed = 0;
async function check(name,fn) {await fn(); console.log('PASS:', name); passed++;}
async function setup(browser) {
 const state = {
  branches:[mkBranch('ok','Success branch'),mkBranch('lost','Lost response branch'),mkBranch('denied','Protected branch'),mkBranch('missing','Missing branch')],
  categories:[{_id:'cat',name:'Website Development'}],
  invoices:[mkInvoice('draft','draft'),mkInvoice('issued','issued')],
  projects:[structuredClone(project)],tasks:[mkTask('task','Test task')],
  requests:[], delays:{}, fail:{}, getDelay:{}, reads:{}
 };
 const context=await browser.newContext({viewport:{width:1450,height:900}});
 await context.addInitScript(user=>{
  localStorage.setItem('ems_access_token','synthetic-token');
  localStorage.setItem('ems_refresh_token','synthetic-refresh');
  localStorage.setItem('ems_employee',JSON.stringify(user));
 },me);
 const page=await context.newPage(), errors=[];
 page.setDefaultTimeout(10000);
 page.on('pageerror', e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.hostname!=='ems-confirm.test') return route.abort();
  if(url.pathname.startsWith('/api/v1/')){
   const endpoint=url.pathname.slice('/api/v1'.length),method=req.method();
   const send=(data,metadata,status=200,message='Synthetic response')=>route.fulfill({status,contentType:'application/json',body:JSON.stringify({success:status<400,data,...(metadata?{meta:metadata}:{}),message})});
   if(method==='GET'){
    state.reads[endpoint]=(state.reads[endpoint]??0)+1;
    if(state.getDelay[endpoint]) await sleep(state.getDelay[endpoint]);
    if(endpoint==='/auth/me') return send(me);
    if(endpoint==='/branches') return send(state.branches);
    if(endpoint==='/service-categories') return send(state.categories);
    if(endpoint==='/invoices') return send(state.invoices,meta(state.invoices));
    if(endpoint==='/projects') return send(state.projects,meta(state.projects));
    if(endpoint==='/tasks') return send(state.tasks,meta(state.tasks));
    if(endpoint==='/tasks/summary') return send({total:state.tasks.length,todo:state.tasks.length,progress:0,hold:0,pending:0,completed:0,cancelled:0,reopened:0});
    if(endpoint==='/tasks/filter-options') return send({projects:[project],companies:[]});
    if(endpoint==='/tasks/timer/current') return send(null);
    if(endpoint.includes('/timer/total/')) return send({totalSeconds:0});
    if(endpoint==='/employees') return send([],meta([]));
    if(endpoint.includes('settings')) return send({companyName:'Test EMS',themeColor:'#4338ca'});
    return send([]);
   }
   state.requests.push(method+' '+endpoint);
   if(state.delays[endpoint]) await sleep(state.delays[endpoint]);
   const failure=state.fail[endpoint];
   if(failure==='denied') return send(null,undefined,403,'You do not have permission to remove this record');
   if(method==='DELETE'){
    const parts=endpoint.split('/'),id=parts[2];
    const key={'branches':'branches','service-categories':'categories','invoices':'invoices','tasks':'tasks'}[parts[1]];
    if(key) state[key]=state[key].filter(x=>x._id!==id);
    if(parts[1]==='projects'&&parts[3]==='team-members')state.projects[0].teamMembers=[];
    if(failure==='lost') return route.abort('connectionreset');
    if(failure==='missing') return send(null,undefined,404,'Record not found');
    return send(null);
   }
   if(method==='PATCH'&&endpoint.endsWith('/cancel')){
    state.invoices=state.invoices.map(x=>x._id===endpoint.split('/')[2]?{...x,status:'cancelled'}:x);
    return send(null);
   }
   return send(null);
  }
  const relative=url.pathname.startsWith('/assets/')?url.pathname.slice(1):url.pathname==='/favicon.ico'?'favicon.ico':'index.html';
  const target=path.join(root,relative);
  if(!fs.existsSync(target))return route.fulfill({status:404,body:'Not found'});
  return route.fulfill({path:target,contentType:mime[path.extname(target)]||'application/octet-stream'});
 });
 const visit = async route=>page.goto('http://ems-confirm.test'+route);
 return {state,context,page,errors,visit};
}
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.EMS_CHROMIUM_EXECUTABLE?{executablePath:process.env.EMS_CHROMIUM_EXECUTABLE}:{}),args:['--no-sandbox','--disable-dev-shm-usage']});
 const {state,context,page,errors,visit}=await setup(browser);
 const dialog=name=>page.getByRole('dialog',{name,exact:true});
 const branchRow=name=>page.getByRole('row').filter({hasText:name});
 const callCount=endpoint=>state.requests.filter(r=>r.endsWith(' '+endpoint)).length;
 try{
  await visit('/branches');
  await check('Successful delete closes before a slow list refresh; double-click and Escape cannot resend',async()=>{
   state.delays['/branches/ok']=600;
   await branchRow('Success branch').getByRole('button',{name:'Delete branch'}).click();
   const d=dialog('Delete branch'),b=d.getByRole('button',{name:'Delete',exact:true});
   await d.waitFor();state.getDelay['/branches']=2000;
   await b.evaluate(el=>{el.click();el.click()});
   await page.waitForFunction(()=>document.querySelector('[data-ems-modal] button[disabled]'));
   assert.ok(await b.isDisabled());assert.ok(await d.getByRole('button',{name:'Cancel',exact:true}).isDisabled());
   assert.ok(await d.getByRole('button',{name:'Close',exact:true}).isDisabled());
   await page.keyboard.press('Escape');assert.ok(await d.isVisible());
   await d.waitFor({state:'detached',timeout:1500});
   assert.equal(callCount('/branches/ok'),1);
   await branchRow('Success branch').waitFor({state:'detached',timeout:5000});
   state.getDelay['/branches']=0;
  });
  await check('Lost response after server deletion refreshes list, displays uncertainty and blocks duplicate delete',async()=>{
   state.fail['/branches/lost']='lost';
   await branchRow('Lost response branch').getByRole('button',{name:'Delete branch'}).click();
   const d=dialog('Delete branch'),b=d.getByRole('button',{name:'Delete',exact:true});
   await b.click();await d.getByRole('alert').waitFor();
   assert.match(await d.getByRole('alert').innerText(),/may already have been applied/);
   assert.ok(await b.isDisabled());assert.equal(callCount('/branches/lost'),1);
   await branchRow('Lost response branch').waitFor({state:'detached'});
   await d.getByRole('button',{name:'Close',exact:true}).last().click();await d.waitFor({state:'detached'});
  });
  await check('Permission error shows backend message and does not remove the record',async()=>{
   state.fail['/branches/denied']='denied';
   await branchRow('Protected branch').getByRole('button',{name:'Delete branch'}).click();
   const d=dialog('Delete branch');
   await d.getByRole('button',{name:'Delete',exact:true}).click();
   await d.getByRole('alert').waitFor();
   assert.match(await d.getByRole('alert').innerText(),/do not have permission/);
   assert.ok(await branchRow('Protected branch').isVisible());
   await page.keyboard.press('Escape');await d.waitFor({state:'detached'});
  });
  await check('404 stale record is not treated as success; dialog closes and refreshes',async()=>{
   state.fail['/branches/missing']='missing';
   await branchRow('Missing branch').getByRole('button',{name:'Delete branch'}).click();
   const d=dialog('Delete branch');
   await d.getByRole('button',{name:'Delete',exact:true}).click();await d.getByRole('alert').waitFor();
   assert.match(await d.getByRole('alert').innerText(),/no longer available/);
   await branchRow('Missing branch').waitFor({state:'detached'});await d.getByRole('button',{name:'Close',exact:true}).last().click();await d.waitFor({state:'detached'});
  });
  await check('Category delete shows pending state, sends one request and closes',async()=>{
   await visit('/customers/categories');await page.getByRole('button',{name:'Delete category'}).click();
   state.delays['/service-categories/cat']=500;
   const d=dialog('Delete category?'),b=d.getByRole('button',{name:'Delete',exact:true});
   await b.evaluate(el=>{el.click();el.click()});await page.waitForFunction(()=>document.querySelector('[data-ems-modal] button[disabled]'));
   assert.ok(await b.isDisabled());await d.waitFor({state:'detached'});assert.equal(callCount('/service-categories/cat'),1);
  });
  await check('Invoice delete and cancel both lock and close after successful responses',async()=>{
   await visit('/customers/invoices');
   for(const [id,action,title] of [['draft','Delete','Delete invoice?'],['issued','Cancel','Cancel invoice?']]){
    const card=page.locator('article').filter({hasText:'INV-'+id});await card.getByRole('button',{name:action,exact:true}).click();
    const endpoint='/invoices/'+id+(id==='issued'?'/cancel':'');state.delays[endpoint]=500;
    const d=dialog(title),b=d.getByRole('button',{name:id==='issued'?'Cancel invoice':'Delete',exact:true});
    await b.evaluate(el=>{el.click();el.click()});await page.waitForFunction(()=>document.querySelector('[data-ems-modal] button[disabled]'));
    assert.ok(await b.isDisabled());await d.waitFor({state:'detached'});assert.equal(callCount(endpoint),1);
   }
  });
  await check('Nested project-team confirmation respects Escape and keeps parent open after success',async()=>{
   await visit('/projects');await page.getByRole('button',{name:'Team',exact:true}).click();
   const parent=dialog('Team — Test project');await parent.waitFor();
   await parent.getByRole('button',{name:'Remove team member'}).click();
   const d=dialog('Remove team member');await d.waitFor();
   await page.keyboard.press('Escape');await d.waitFor({state:'detached'});assert.ok(await parent.isVisible());
   await parent.getByRole('button',{name:'Remove team member'}).click();
   state.delays['/projects/project/team-members/person']=500;
   await d.getByRole('button',{name:'Remove',exact:true}).click();
   await page.keyboard.press('Escape');assert.ok(await d.isVisible());assert.ok(await parent.isVisible());
   await d.waitFor({state:'detached'});assert.ok(await parent.isVisible());await parent.getByText('No team members yet.').waitFor();
  });
  await check('Task deletion closes confirmation and refreshes task list',async()=>{
   await visit('/tasks');await page.getByRole('button',{name:'Delete task'}).click();
   const d=dialog('Delete task');await d.getByRole('button',{name:'Delete',exact:true}).click();
   await d.waitFor({state:'detached'});await page.getByRole('heading',{name:'Test task'}).waitFor({state:'detached'});
  });
  assert.deepEqual(errors,[]);console.log('All '+passed+' confirmation browser checks passed.');
 }catch(e){ console.error('Page:',page.url(),'errors:',errors,'API reads:',state.reads); console.error((await page.locator('body').innerText()).slice(0,1500)); throw e; }finally{await context.close();await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
