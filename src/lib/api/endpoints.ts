import { rawRequest, requestStandard } from './client';
import type {
  AuditLogResponse,
  AuditLogsListParams,
  BatchCreate,
  BatchesListParams,
  BatchListData,
  BatchResponse,
  BatchUpdate,
  IngredientCreate,
  IngredientDetailResponse,
  IngredientResponse,
  IngredientsListParams,
  IngredientUpdate,
  LoginPayload,
  LoginResponse,
  MonitoringSummaryResponse,
  PaginatedData,
  ReminderSettingResponse,
  ReminderSettingUpdate,
  UserProfileResponse,
} from './types';

// 1. Health
export const healthApi = {
  /** GET /api/v1/health */
  check: (signal?: AbortSignal) =>
    requestStandard<Record<string, string>>('/api/v1/health', { auth: false, signal }),
};

// 2. Authentication
export const authApi = {
  /** POST /api/v1/auth/login (OAuth2 password form) */
  login: (payload: LoginPayload, signal?: AbortSignal) =>
    rawRequest<LoginResponse>('/api/v1/auth/login', {
      method: 'POST',
      auth: false,
      form: {
        username: payload.username,
        password: payload.password,
        grant_type: payload.grant_type ?? 'password',
        scope: payload.scope ?? '',
        client_id: payload.client_id ?? undefined,
        client_secret: payload.client_secret ?? undefined,
      },
      signal,
    }),

  /** GET /api/v1/auth/me */
  me: (signal?: AbortSignal) =>
    requestStandard<UserProfileResponse>('/api/v1/auth/me', { signal }),

  /** POST /api/v1/auth/logout */
  logout: (signal?: AbortSignal) =>
    requestStandard<null>('/api/v1/auth/logout', { method: 'POST', signal }),
};

// 3. Master Ingredients
export const ingredientsApi = {
  /** GET /api/v1/ingredients */
  list: (params: IngredientsListParams = {}, signal?: AbortSignal) =>
    requestStandard<PaginatedData<IngredientResponse>>('/api/v1/ingredients', {
      query: {
        search: params.search,
        page: params.page ?? 1,
        limit: params.limit ?? 20,
      },
      signal,
    }),

  /** POST /api/v1/ingredients */
  create: (payload: IngredientCreate, signal?: AbortSignal) =>
    requestStandard<IngredientResponse>('/api/v1/ingredients', {
      method: 'POST',
      body: payload,
      signal,
    }),

  /** GET /api/v1/ingredients/{ingredient_id} */
  detail: (ingredientId: number, signal?: AbortSignal) =>
    requestStandard<IngredientDetailResponse>(`/api/v1/ingredients/${ingredientId}`, { signal }),

  /** PUT /api/v1/ingredients/{ingredient_id} */
  update: (ingredientId: number, payload: IngredientUpdate, signal?: AbortSignal) =>
    requestStandard<IngredientResponse>(`/api/v1/ingredients/${ingredientId}`, {
      method: 'PUT',
      body: payload,
      signal,
    }),

  /** DELETE /api/v1/ingredients/{ingredient_id} (pemilik only) */
  remove: (ingredientId: number, signal?: AbortSignal) =>
    requestStandard<null>(`/api/v1/ingredients/${ingredientId}`, {
      method: 'DELETE',
      signal,
    }),
};

// 4. Stock Batches & FEFO Monitoring
export const batchesApi = {
  /** GET /api/v1/batches/monitoring */
  monitoring: (signal?: AbortSignal) =>
    requestStandard<MonitoringSummaryResponse>('/api/v1/batches/monitoring', { signal }),

  /** GET /api/v1/batches */
  list: (params: BatchesListParams = {}, signal?: AbortSignal) =>
    requestStandard<BatchListData>('/api/v1/batches', {
      query: {
        ingredient_id: params.ingredient_id,
        status: params.status,
        page: params.page ?? 1,
        limit: params.limit ?? 20,
      },
      signal,
    }),

  /** POST /api/v1/batches */
  create: (payload: BatchCreate, signal?: AbortSignal) =>
    requestStandard<BatchResponse>('/api/v1/batches', {
      method: 'POST',
      body: payload,
      signal,
    }),

  /** PUT /api/v1/batches/{batch_id} */
  update: (batchId: number, payload: BatchUpdate, signal?: AbortSignal) =>
    requestStandard<BatchResponse>(`/api/v1/batches/${batchId}`, {
      method: 'PUT',
      body: payload,
      signal,
    }),

  /** DELETE /api/v1/batches/{batch_id} (pemilik only) */
  remove: (batchId: number, signal?: AbortSignal) =>
    requestStandard<null>(`/api/v1/batches/${batchId}`, {
      method: 'DELETE',
      signal,
    }),
};

// 5. Reminder Settings
export const reminderSettingsApi = {
  /** GET /api/v1/reminder-settings */
  get: (signal?: AbortSignal) =>
    requestStandard<ReminderSettingResponse>('/api/v1/reminder-settings', { signal }),

  /** PUT /api/v1/reminder-settings (pemilik only) */
  update: (payload: ReminderSettingUpdate, signal?: AbortSignal) =>
    requestStandard<ReminderSettingResponse>('/api/v1/reminder-settings', {
      method: 'PUT',
      body: payload,
      signal,
    }),
};

// 6. Security Audit Logs
export const auditLogsApi = {
  /** GET /api/v1/audit-logs (pemilik only) */
  list: (params: AuditLogsListParams = {}, signal?: AbortSignal) =>
    requestStandard<PaginatedData<AuditLogResponse>>('/api/v1/audit-logs', {
      query: {
        entity_type: params.entity_type,
        action: params.action,
        user_id: params.user_id,
        page: params.page ?? 1,
        limit: params.limit ?? 25,
      },
      signal,
    }),
};
