import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderKanban, Pencil, Plus, Search, Tags, Trash2 } from 'lucide-react';
import { Button } from '@/components/atoms/Button';
import { Input } from '@/components/atoms/Input';
import { Modal } from '@/components/molecules/Modal';
import { ConfirmDialog } from '@/components/molecules/ConfirmDialog';
import { createServiceCategory, deleteServiceCategory, listServiceCategories, updateServiceCategory } from '@/features/customers/categoryService';

export function CategoriesPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [error, setError] = useState('');
  const q = useQuery({ queryKey: ['service-categories'], queryFn: listServiceCategories });
  const refresh = () => qc.invalidateQueries({ queryKey: ['service-categories'] });
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (q.data ?? []).filter((category) => !term || category.name.toLowerCase().includes(term));
  }, [q.data, search]);

  const save = useMutation({
    mutationFn: async () => {
      const value = name.trim();
      if (value.length < 2) throw new Error('Category name is required');
      return editing ? updateServiceCategory(editing.id, value) : createServiceCategory(value);
    },
    onSuccess: () => {
      setName(''); setEditing(null); setError(''); setModalOpen(false); refresh();
    },
    onError: (e: any) => setError(e?.response?.data?.message || e.message || 'Unable to save category'),
  });
  const remove = useMutation({
    mutationFn: deleteServiceCategory,
    onSettled: () => { void refresh(); },
  });

  const openAdd = () => { setEditing(null); setName(''); setError(''); setModalOpen(true); };
  const openEdit = (id: string, current: string) => { setEditing({ id, name: current }); setName(current); setError(''); setModalOpen(true); };

  return <div className="space-y-6">
    <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary-600">Customers · Category</p>
        <h1 className="mt-1 text-2xl font-bold text-heading">Service Categories</h1>
        <p className="mt-1 max-w-2xl text-sm text-subtle">Manage the services used in invoice items and category-wise sales reporting.</p>
      </div>
      <Button onClick={openAdd}><Plus className="h-4 w-4"/>Add Category</Button>
    </div>

    <section className="grid gap-4 md:grid-cols-3">
      <div className="rounded-2xl border border-line bg-surface p-5 shadow-panel">
        <div className="flex items-center gap-3"><div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-50 text-primary-600 dark:bg-primary-950/30"><Tags className="h-5 w-5"/></div><div><p className="text-xs text-subtle">Total categories</p><p className="text-2xl font-bold text-heading">{q.data?.length ?? 0}</p></div></div>
      </div>
      <div className="rounded-2xl border border-line bg-surface p-5 shadow-panel md:col-span-2">
        <div className="relative"><Search className="absolute left-3 top-2.5 h-4 w-4 text-faint"/><Input className="pl-9" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search categories..."/></div>
      </div>
    </section>

    <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {filtered.map((category, index) => <article key={category._id} className="group rounded-2xl border border-line bg-surface p-5 shadow-panel transition hover:-translate-y-0.5 hover:shadow-lg">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-muted text-primary-600"><FolderKanban className="h-5 w-5"/></div>
            <div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-wide text-faint">Category {String(index + 1).padStart(2,'0')}</p><h3 className="mt-1 truncate font-semibold text-heading">{category.name}</h3><p className="mt-1 text-xs text-subtle">Available while creating invoice items</p></div>
          </div>
          <div className="flex gap-1 opacity-100 transition lg:opacity-0 lg:group-hover:opacity-100">
            <button className="rounded-lg p-2 text-subtle hover:bg-muted hover:text-heading" onClick={()=>openEdit(category._id,category.name)} aria-label="Edit category"><Pencil className="h-4 w-4"/></button>
            <button className="rounded-lg p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/20" onClick={()=>setDeleteTarget({id:category._id,name:category.name})} aria-label="Delete category"><Trash2 className="h-4 w-4"/></button>
          </div>
        </div>
      </article>)}
    </section>

    {!q.isLoading && !filtered.length && <div className="rounded-2xl border border-dashed border-line p-10 text-center text-subtle">No categories match your search.</div>}

    <Modal isOpen={modalOpen} onClose={()=>setModalOpen(false)} title={editing ? 'Edit category' : 'Add category'} footer={<><Button variant="secondary" onClick={()=>setModalOpen(false)}>Cancel</Button><Button onClick={()=>save.mutate()} isLoading={save.isPending}>{editing ? 'Update Category' : 'Add Category'}</Button></>}>
      <div className="space-y-3"><div><label className="mb-1 block text-sm font-medium text-heading">Category name <span className="text-red-500">*</span></label><Input value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Website Development" autoFocus/></div>{error&&<p className="text-sm text-red-600">{error}</p>}<p className="text-xs text-subtle">Renaming a category will not rewrite the category name already saved on older invoices.</p></div>
    </Modal>

    <ConfirmDialog isOpen={!!deleteTarget} title="Delete category?" message={`${deleteTarget?.name ?? 'This category'} will no longer be available for new invoice items. Existing invoices keep their saved category.`} confirmLabel="Delete" isLoading={remove.isPending} onCancel={()=>setDeleteTarget(null)} onConfirm={async()=>{if(deleteTarget) await remove.mutateAsync(deleteTarget.id);}}/>
  </div>;
}
