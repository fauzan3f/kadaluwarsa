// Exact TypeScript contracts derived from openapi.json (v1.0.0)

export type ExpirationStatus = 'AMAN' | 'MENDEKATI_KEDALUWARSA' | 'KEDALUWARSA';

export type UserRole = 'pemilik' | 'karyawan' | string;

export interface StandardResponse<T> {
  success: boolean;
  message: string;
  data: T | null;
}

export interface ValidationErrorItem {
  loc: (string | number)[];
  msg: string;
  type: string;
}

export interface HTTPValidationError {
  detail: ValidationErrorItem[];
}

export interface AuthUserSummary {
  id: number;
  username: string;
  full_name: string;
  role: UserRole;
}

export interface UserProfileResponse {
  id: number;
  username: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
}

export interface LoginPayload {
  username: string;
  password: string;
  grant_type?: 'password' | null;
  scope?: string;
  client_id?: string | null;
  client_secret?: string | null;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user: AuthUserSummary;
}

export interface PaginatedData<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export interface IngredientResponse {
  id: number;
  name: string;
  unit: string;
  description: string | null;
  total_quantity: string;
  batch_count: number;
  created_at: string;
  updated_at: string;
}

export interface IngredientBatchItem {
  id: number;
  batch_code: string | null;
  quantity: string;
  expiry_date: string;
  days_remaining: number;
  status: ExpirationStatus | string;
  notes: string | null;
  created_at: string;
}

export interface IngredientDetailResponse {
  id: number;
  name: string;
  unit: string;
  description: string | null;
  total_quantity: string;
  batches: IngredientBatchItem[];
  created_at: string;
  updated_at: string;
}

export interface IngredientCreate {
  name: string;
  unit: string;
  description?: string | null;
}

export interface IngredientUpdate {
  name?: string | null;
  unit?: string | null;
  description?: string | null;
}

export interface BatchResponse {
  id: number;
  ingredient_id: number;
  ingredient_name: string;
  unit: string;
  batch_code: string | null;
  quantity: string;
  expiry_date: string;
  days_remaining: number;
  status: ExpirationStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface BatchListData {
  items: BatchResponse[];
  reminder_days_threshold: number;
  total: number;
  page: number;
  limit: number;
}

export interface BatchCreate {
  ingredient_id: number;
  batch_code?: string | null;
  quantity: number | string;
  expiry_date: string;
  notes?: string | null;
}

export interface BatchUpdate {
  batch_code?: string | null;
  quantity?: number | string | null;
  expiry_date?: string | null;
  notes?: string | null;
}

export interface MonitoringCounts {
  total_batches: number;
  aman_count: number;
  mendekati_kedaluwarsa_count: number;
  kedaluwarsa_count: number;
}

export interface MonitoringSummaryResponse {
  reminder_days_threshold: number;
  summary: MonitoringCounts;
  expired_items: BatchResponse[];
  nearing_expiry_items: BatchResponse[];
}

export interface ReminderSettingResponse {
  id: number;
  reminder_days_threshold: number;
  updated_by: number | null;
  updated_at: string;
}

export interface ReminderSettingUpdate {
  reminder_days_threshold: number;
}

export interface AuditLogResponse {
  id: number;
  user_id: number | null;
  username_snapshot: string;
  action: string;
  entity_type: string;
  entity_id: number | null;
  details: Record<string, unknown> | null;
  created_at: string;
}

export interface IngredientsListParams {
  search?: string | null;
  page?: number;
  limit?: number;
}

export interface BatchesListParams {
  ingredient_id?: number | null;
  status?: ExpirationStatus | null;
  page?: number;
  limit?: number;
}

export interface AuditLogsListParams {
  entity_type?: string | null;
  action?: string | null;
  user_id?: number | null;
  page?: number;
  limit?: number;
}
