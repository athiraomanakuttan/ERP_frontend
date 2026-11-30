import { apiClient } from '@/services/apiClient';

export interface InvoiceFollowUp {
  _id: string; invoice: string; customer: string; followUpDate: string; message: string; contactPerson: string; contactNumber: string;
  createdBy?: { firstName?: string; lastName?: string } | string; createdAt: string;
}
export interface FollowUpPayload { followUpDate: string; message: string; contactPerson?: string; contactNumber?: string; }
export async function listInvoiceFollowUps(invoiceId: string) { const { data } = await apiClient.get(`/invoice-follow-ups/invoice/${invoiceId}`); return data.data as InvoiceFollowUp[]; }
export async function createInvoiceFollowUp(invoiceId: string, payload: FollowUpPayload) { const { data } = await apiClient.post(`/invoice-follow-ups/invoice/${invoiceId}`, payload); return data.data as InvoiceFollowUp; }
export async function deleteInvoiceFollowUp(id: string) { await apiClient.delete(`/invoice-follow-ups/${id}`); }
