import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AlertTriangle, CalendarClock, CalendarDays, CreditCard, Download, FileText, MessageSquareText, Pencil, Plus, Search, Send, Trash2, XCircle } from 'lucide-react';
import { Button } from '@/components/atoms/Button';
import { Input } from '@/components/atoms/Input';
import { Select } from '@/components/atoms/Select';
import { ConfirmDialog } from '@/components/molecules/ConfirmDialog';
import { Modal } from '@/components/molecules/Modal';
import { PaymentHistory } from '@/features/customers/PaymentHistory';
import { InvoiceFollowUps } from '@/features/customers/InvoiceFollowUps';
import { deleteInvoice, downloadInvoiceDocx, downloadInvoicePdf, issueInvoice, cancelInvoice, listInvoices, Invoice } from '@/features/customers/invoiceService';
import { Customer } from '@/features/customers/customerService';

const statusClass:Record<string,string>={draft:'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',issued:'bg-blue-50 text-blue-700 dark:bg-blue-950/30 dark:text-blue-300',partially_paid:'bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-300',paid:'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300',cancelled:'bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-300'};
function dueMeta(inv:Invoice){const due=new Date(inv.dueDate);due.setHours(0,0,0,0);const now=new Date();now.setHours(0,0,0,0);const days=Math.round((due.getTime()-now.getTime())/86400000);if(['paid','cancelled'].includes(inv.status))return null;if(days<0)return{label:`Overdue by ${Math.abs(days)} day${Math.abs(days)===1?'':'s'}`,className:'text-red-600 bg-red-50 dark:bg-red-950/20'};if(days===0)return{label:'Due today',className:'text-amber-700 bg-amber-50 dark:bg-amber-950/20'};return{label:`Due in ${days} day${days===1?'':'s'}`,className:'text-blue-700 bg-blue-50 dark:bg-blue-950/20'};}

type DetailModal = { type:'payments'|'followups'; invoice:Invoice } | null;

export function InvoicesPage(){
 const [confirm,setConfirm]=useState<{id:string;kind:'delete'|'cancel'}|null>(null);
 const [detailModal,setDetailModal]=useState<DetailModal>(null);
 const [search,setSearch]=useState(''); const [status,setStatus]=useState(''); const [fromDate,setFromDate]=useState(''); const [toDate,setToDate]=useState('');
 const [sortBy,setSortBy]=useState<''|'dueDate'|'invoiceDate'|'amount'|'createdAt'>(''); const [sortOrder,setSortOrder]=useState<'asc'|'desc'>('desc'); const [page,setPage]=useState(1); const qc=useQueryClient();
 const q=useQuery({queryKey:['invoices',search,status,fromDate,toDate,sortBy,sortOrder,page],queryFn:()=>listInvoices({search:search||undefined,status:status||undefined,fromDate:fromDate||undefined,toDate:toDate||undefined,sortBy:sortBy||undefined,sortOrder:sortBy?sortOrder:undefined,page,limit:16})});
 const refresh=()=>qc.invalidateQueries({queryKey:['invoices']});
 const issue=useMutation({mutationFn:issueInvoice,onSuccess:refresh});
 const remove=useMutation({mutationFn:deleteInvoice,onSettled:()=>{void refresh()}});
 const cancel=useMutation({mutationFn:cancelInvoice,onSettled:()=>{void refresh()}});
 const meta=q.data?.meta;
 const reset=()=>{setSearch('');setStatus('');setFromDate('');setToDate('');setSortBy('');setSortOrder('desc');setPage(1)};
 const changeSort=(value:string)=>{const next=value as typeof sortBy;setSortBy(next);setSortOrder(next==='dueDate'?'asc':'desc');setPage(1)};

 return <div className="space-y-6">
  <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary-600">Customers · Invoices</p><h1 className="mt-1 text-2xl font-bold text-heading">Invoice List</h1><p className="mt-1 text-sm text-subtle">Newest invoices appear first. Use sorting only when you want to prioritise by due date, amount or invoice date.</p></div><Link to="/customers/invoices/create"><Button><Plus className="h-4 w-4"/>Create Invoice</Button></Link></div>

  <section className="rounded-2xl border border-line bg-surface p-4 shadow-panel">
   <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[1.5fr_155px_155px_155px_190px_160px_auto]">
    <div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-faint"/><Input className="pl-9" value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}} placeholder="Search invoice, customer, order or subject..."/></div>
    <Select value={status} onChange={e=>{setStatus(e.target.value);setPage(1)}}><option value="">All statuses</option><option value="draft">Draft</option><option value="issued">Issued</option><option value="partially_paid">Partially paid</option><option value="paid">Paid</option><option value="cancelled">Cancelled</option></Select>
    <Input type="date" value={fromDate} onChange={e=>{setFromDate(e.target.value);setPage(1)}} aria-label="Invoice from date"/>
    <Input type="date" value={toDate} onChange={e=>{setToDate(e.target.value);setPage(1)}} aria-label="Invoice to date"/>
    <Select value={sortBy} onChange={e=>changeSort(e.target.value)}><option value="">Newest added (default)</option><option value="dueDate">Sort by due date</option><option value="invoiceDate">Sort by invoice date</option><option value="amount">Sort by amount</option><option value="createdAt">Sort by created date</option></Select>
    <Select value={sortOrder} disabled={!sortBy} onChange={e=>{setSortOrder(e.target.value as any);setPage(1)}}><option value="asc">{sortBy==='amount'?'Low → High':'Earliest → Latest'}</option><option value="desc">{sortBy==='amount'?'High → Low':'Latest → Earliest'}</option></Select>
    <Button variant="secondary" onClick={reset}>Reset</Button>
   </div>
  </section>

  <div className="space-y-4">{(q.data?.items??[]).map((inv:Invoice)=>{
    const due=dueMeta(inv); const customer=typeof inv.customer==='string'?undefined:inv.customer as Customer; const canTrack=['issued','partially_paid','paid'].includes(inv.status);
    return <article key={inv._id} className="overflow-hidden rounded-2xl border border-line bg-surface shadow-panel transition hover:border-primary-200 dark:hover:border-primary-900/60">
      <div className="grid gap-5 p-5 xl:grid-cols-[1fr_320px]">
       <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2"><div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50 text-primary-600 dark:bg-primary-950/30"><FileText className="h-4.5 w-4.5"/></div><div><h3 className="font-bold text-heading">{inv.invoiceNumber}</h3><p className="text-xs text-faint">Added {new Date(inv.createdAt).toLocaleString()}</p></div><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${statusClass[inv.status]}`}>{inv.status.replace('_',' ')}</span>{due&&<span className={`flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${due.className}`}>{due.label.startsWith('Overdue')?<AlertTriangle className="h-3 w-3"/>:<CalendarClock className="h-3 w-3"/>}{due.label}</span>}</div>
        <div className="mt-4"><p className="text-lg font-semibold text-heading">{inv.customerName}</p><p className="mt-0.5 text-sm text-subtle">{inv.subject}</p></div>
        <div className="mt-4 grid gap-2 text-sm sm:grid-cols-2 xl:grid-cols-3"><span className="flex items-center gap-1.5 text-body"><CalendarDays className="h-4 w-4 text-faint"/>Invoice {new Date(inv.invoiceDate).toLocaleDateString()}</span><span className="text-body"><span className="text-faint">Due:</span> {new Date(inv.dueDate).toLocaleDateString()}</span><span className="text-body"><span className="text-faint">VAT:</span> {inv.vatPercent}%</span></div>
       </div>
       <div className="rounded-2xl border border-line bg-muted/50 p-4"><div className="flex justify-between text-sm"><span className="text-subtle">Grand total</span><strong className="text-heading">{inv.currency} {inv.grandTotal.toFixed(3)}</strong></div><div className="mt-2 flex justify-between text-sm"><span className="text-subtle">Paid</span><span className="text-heading">{inv.currency} {inv.amountPaid.toFixed(3)}</span></div><div className="mt-3 flex justify-between border-t border-line pt-3"><span className="font-medium text-heading">Balance</span><strong className="text-heading">{inv.currency} {inv.balanceDue.toFixed(3)}</strong></div></div>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-line bg-muted/20 px-5 py-3">
       {inv.status==='draft'&&<><Link to={`/customers/invoices/${inv._id}/edit`}><Button size="sm" variant="secondary"><Pencil className="h-3.5 w-3.5"/>Edit</Button></Link><Button size="sm" onClick={()=>issue.mutate(inv._id)}><Send className="h-3.5 w-3.5"/>Issue</Button></>}
       {canTrack&&<><Button size="sm" variant="secondary" onClick={()=>setDetailModal({type:'payments',invoice:inv})}><CreditCard className="h-3.5 w-3.5"/>View Payments</Button><Button size="sm" variant="secondary" onClick={()=>setDetailModal({type:'followups',invoice:inv})}><MessageSquareText className="h-3.5 w-3.5"/>View Follow-ups</Button></>}
       <div className="ml-auto flex flex-wrap gap-2"><Button size="sm" variant="ghost" onClick={()=>downloadInvoicePdf(inv)}><Download className="h-3.5 w-3.5"/>PDF</Button><Button size="sm" variant="ghost" onClick={()=>downloadInvoiceDocx(inv)}><Download className="h-3.5 w-3.5"/>DOCX</Button>{['draft','cancelled'].includes(inv.status)&&<Button size="sm" variant="ghost" onClick={()=>setConfirm({id:inv._id,kind:'delete'})}><Trash2 className="h-3.5 w-3.5"/>Delete</Button>}{inv.status==='issued'&&<Button size="sm" variant="ghost" onClick={()=>setConfirm({id:inv._id,kind:'cancel'})}><XCircle className="h-3.5 w-3.5"/>Cancel</Button>}</div>
      </div>
    </article>})}</div>

  {!q.isLoading&&!q.data?.items.length&&<div className="rounded-2xl border border-dashed border-line p-10 text-center text-subtle">No invoices match the selected filters.</div>}
  {(meta?.totalPages??1)>1&&<div className="flex items-center justify-between"><p className="text-sm text-subtle">Page {meta.page} of {meta.totalPages} · {meta.total} invoices</p><div className="flex gap-2"><Button size="sm" variant="secondary" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Previous</Button><Button size="sm" variant="secondary" disabled={page>=meta.totalPages} onClick={()=>setPage(p=>p+1)}>Next</Button></div></div>}

  <Modal isOpen={detailModal?.type==='payments'} onClose={()=>setDetailModal(null)} title={`Payments · ${detailModal?.invoice.invoiceNumber ?? ''}`} size="large">
   {detailModal?.type==='payments'&&<><div className="mb-4 grid gap-3 rounded-xl bg-muted p-4 sm:grid-cols-3"><div><p className="text-xs text-subtle">Customer</p><p className="font-semibold text-heading">{detailModal.invoice.customerName}</p></div><div><p className="text-xs text-subtle">Paid</p><p className="font-semibold text-heading">{detailModal.invoice.currency} {detailModal.invoice.amountPaid.toFixed(3)}</p></div><div><p className="text-xs text-subtle">Balance</p><p className="font-semibold text-heading">{detailModal.invoice.currency} {detailModal.invoice.balanceDue.toFixed(3)}</p></div></div><PaymentHistory expanded invoiceId={detailModal.invoice._id} currency={detailModal.invoice.currency}/></>}
  </Modal>

  <Modal isOpen={detailModal?.type==='followups'} onClose={()=>setDetailModal(null)} title={`Follow-ups · ${detailModal?.invoice.invoiceNumber ?? ''}`} size="large">
   {detailModal?.type==='followups'&&<InvoiceFollowUps expanded invoiceId={detailModal.invoice._id} customer={typeof detailModal.invoice.customer==='string'?undefined:detailModal.invoice.customer as Customer}/>} 
  </Modal>

  <ConfirmDialog isOpen={!!confirm} title={confirm?.kind==='delete'?'Delete invoice?':'Cancel invoice?'} message={confirm?.kind==='delete'?'The invoice will be soft-deleted.':'The invoice will remain in history and no longer be collectible.'} confirmLabel={confirm?.kind==='delete'?'Delete':'Cancel invoice'} isLoading={remove.isPending||cancel.isPending} onCancel={()=>setConfirm(null)} onConfirm={async()=>{if(confirm) await (confirm.kind==='delete'?remove.mutateAsync(confirm.id):cancel.mutateAsync(confirm.id));}}/>
 </div>;
}
