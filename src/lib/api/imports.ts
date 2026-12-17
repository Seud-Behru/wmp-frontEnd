import { apiRequest } from '@/lib/api/client';
import type { components } from '@/lib/api/generated/schema';

export type ImportBatch = components['schemas']['imports.ImportBatch'];
export type ValidationReport = components['schemas']['imports.ValidationReport'];
export type ReconciliationReport = components['schemas']['imports.ReconciliationReport'];
export type ValidationIssue = components['schemas']['imports.ValidationIssue'];

export const importsApi = {
  upload(file: File | Blob, mapping?: Record<string, string>, filename = 'import.xlsx') {
    const formData = new FormData();
    if (file instanceof File) {
      formData.append('file', file);
    } else {
      formData.append('file', file, filename);
    }
    if (mapping) {
      formData.append('mapping', JSON.stringify(mapping));
    }
    return apiRequest<ImportBatch>('/imports', {
      method: 'POST',
      body: formData,
      isMultipart: true,
    });
  },

  get(id: string) {
    return apiRequest<ImportBatch>(`/imports/${encodeURIComponent(id)}`);
  },

  commit(id: string) {
    return apiRequest<ImportBatch>(`/imports/${encodeURIComponent(id)}/commit`, {
      method: 'POST',
    });
  },

  rollback(id: string) {
    return apiRequest<ImportBatch>(`/imports/${encodeURIComponent(id)}/rollback`, {
      method: 'POST',
    });
  },
};
