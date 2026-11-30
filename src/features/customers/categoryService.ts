import { apiClient } from '@/services/apiClient';

export interface ServiceCategory { _id: string; name: string; createdAt: string; updatedAt: string; }
export async function listServiceCategories() { const { data } = await apiClient.get('/service-categories'); return data.data as ServiceCategory[]; }
export async function createServiceCategory(name: string) { const { data } = await apiClient.post('/service-categories', { name }); return data.data as ServiceCategory; }
export async function updateServiceCategory(id: string, name: string) { const { data } = await apiClient.put(`/service-categories/${id}`, { name }); return data.data as ServiceCategory; }
export async function deleteServiceCategory(id: string) { await apiClient.delete(`/service-categories/${id}`); }
