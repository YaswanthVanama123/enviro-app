import {apiClient} from '../client';
import {API_BASE_URL} from '../../../config';

export type SignatureRequestStatus =
  | 'draft'
  | 'ready'
  | 'in_progress'
  | 'declined'
  | 'completed'
  | 'cancelled';

export type SignerStatus = 'pending' | 'sent' | 'signed' | 'declined';

export type SignatureMethod = 'draw' | 'type';

export type SignerRole = 'customer' | 'em_franchisee' | 'witness' | 'other';

export interface SignatureLocation {
  source: 'gps' | 'ip' | 'none';
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  address: string;
  city: string;
  region: string;
  postalCode: string;
  country: string;
  capturedAt: string | null;
  mapUrl: string | null;
}

export interface Signer {
  id: string;
  signatureId: string | null;
  printedName: string;
  name: string;
  email: string;
  title: string;
  role: SignerRole;
  placement: string;
  order: number;
  status: SignerStatus;
  signedAt: string | null;
  signedBy: string | null;
  signedVia: 'in_person' | 'remote_link' | null;
  signatureMethod: SignatureMethod | null;
  typedName: string;
  typedFontFamily: string;
  hasSignatureImage: boolean;
  consentAccepted: boolean;
  location: SignatureLocation | null;
  invitedAt: string | null;
  invitedBy: string | null;
  inviteCount: number;
  declinedAt: string | null;
  declineReason: string;
  addedBy: string | null;
  linkActive: boolean;
  tokenExpiresAt: string | null;
  signingUrl: string | null;
}

export interface SignedPdfInfo {
  available: boolean;
  stale: boolean;
  sizeBytes: number;
  pageCount: number;
  generatedAt: string | null;
  sha256: string | null;
  sourceSha256: string | null;
}

export interface SignatureRequest {
  id: string;
  agreementId: string;
  agreementTitle: string;
  envelopeId: string;
  signedPdf: SignedPdfInfo;
  versionId: string | null;
  versionNumber: number | null;
  versionLabel: string;
  status: SignatureRequestStatus;
  signers: Signer[];
  totalSigners: number;
  signedCount: number;
  pendingCount: number;
  createdBy: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  completedAt: string | null;
}

export interface SignatureDocument {
  kind: 'version' | 'agreement';
  id: string;
  label: string;
  versionNumber: number | null;
  fileName: string;
  sizeBytes: number;
  createdAt: string | null;
  createdBy: string | null;
}

export interface SignatureRoomResponse {
  success: boolean;
  request: SignatureRequest;
  document: SignatureDocument;
  hasNewerVersion: boolean;
  latestVersion: {id: string; versionNumber: number; label: string} | null;
  inviteWarning?: string;
}

export interface SignerInput {
  name: string;
  email?: string;
  title?: string;
  role?: SignerRole;
  placement?: string;
}

export interface CapturedLocation {
  latitude: number;
  longitude: number;
  accuracyMeters?: number;
}

export interface SignPayload {
  method: SignatureMethod;
  printedName: string;
  signatureImage?: string;
  typedName?: string;
  typedFontFamily?: string;
  consentAccepted: boolean;
  location?: CapturedLocation | null;
}

export interface SavedSignature {
  id: string;
  label: string;
  method: 'draw' | 'type' | 'upload';
  typedName: string;
  typedFontFamily: string;
  imageDataUrl: string;
  createdAt: string | null;
}

export interface SavedSignatureInput {
  label: string;
  method: 'draw' | 'type' | 'upload';
  signatureImage: string;
  typedName?: string;
  typedFontFamily?: string;
}

export interface SignatureListFilters {
  page?: number;
  limit?: number;
  search?: string;
  status?: SignatureRequestStatus | 'all';
  mine?: boolean;
}

export interface SignatureSummary {
  actionRequired: number;
  waitingForOthers: number;
  expiringSoon: number;
  completed: number;
  expiringSoonWindowDays: number;
}

export interface SignatureListResponse {
  success: boolean;
  total: number;
  page: number;
  limit: number;
  counts: Record<string, number>;
  summary: SignatureSummary;
  requests: SignatureRequest[];
}

const BASE = '/api/signatures';

function unwrap<T>(response: {data?: T; error?: string}): T {
  if (response.error || !response.data) {
    throw new Error(response.error || 'Signature request failed');
  }
  return response.data;
}

export const signatureApi = {
  async list(
    filters: SignatureListFilters = {},
  ): Promise<SignatureListResponse> {
    const params = new URLSearchParams();
    params.append('page', String(filters.page ?? 1));
    params.append('limit', String(filters.limit ?? 20));
    if (filters.search?.trim()) {
      params.append('search', filters.search.trim());
    }
    if (filters.status && filters.status !== 'all') {
      params.append('status', filters.status);
    }
    if (filters.mine) {
      params.append('mine', 'true');
    }
    return unwrap(
      await apiClient.get<SignatureListResponse>(
        `${BASE}?${params.toString()}`,
      ),
    );
  },

  async getRoom(agreementId: string): Promise<SignatureRoomResponse> {
    return unwrap(
      await apiClient.get<SignatureRoomResponse>(
        `${BASE}/agreement/${agreementId}`,
      ),
    );
  },

  async syncToLatestVersion(
    agreementId: string,
  ): Promise<SignatureRoomResponse> {
    return unwrap(
      await apiClient.post<SignatureRoomResponse>(
        `${BASE}/agreement/${agreementId}/sync-version`,
        {},
      ),
    );
  },

  async addSigner(
    agreementId: string,
    signer: SignerInput,
  ): Promise<SignatureRoomResponse> {
    return unwrap(
      await apiClient.post<SignatureRoomResponse>(
        `${BASE}/agreement/${agreementId}/signers`,
        signer,
      ),
    );
  },

  async updateSigner(
    agreementId: string,
    signerId: string,
    signer: Partial<SignerInput>,
  ): Promise<SignatureRoomResponse> {
    return unwrap(
      await apiClient.patch<SignatureRoomResponse>(
        `${BASE}/agreement/${agreementId}/signers/${signerId}`,
        signer,
      ),
    );
  },

  async removeSigner(
    agreementId: string,
    signerId: string,
  ): Promise<SignatureRoomResponse> {
    return unwrap(
      await apiClient.delete<SignatureRoomResponse>(
        `${BASE}/agreement/${agreementId}/signers/${signerId}`,
      ),
    );
  },

  async sendInvite(
    agreementId: string,
    signerId: string,
    email?: string,
  ): Promise<{success: boolean; signer: Signer; signingUrl: string}> {
    return unwrap(
      await apiClient.post<{
        success: boolean;
        signer: Signer;
        signingUrl: string;
      }>(
        `${BASE}/agreement/${agreementId}/signers/${signerId}/invite`,
        email ? {email} : {},
      ),
    );
  },

  async createLink(
    agreementId: string,
    signerId: string,
  ): Promise<{success: boolean; signer: Signer; signingUrl: string}> {
    return unwrap(
      await apiClient.post<{
        success: boolean;
        signer: Signer;
        signingUrl: string;
      }>(`${BASE}/agreement/${agreementId}/signers/${signerId}/link`, {}),
    );
  },

  async resetSigner(
    agreementId: string,
    signerId: string,
  ): Promise<SignatureRoomResponse> {
    return unwrap(
      await apiClient.post<SignatureRoomResponse>(
        `${BASE}/agreement/${agreementId}/signers/${signerId}/reset`,
        {},
      ),
    );
  },

  async revokeLink(
    agreementId: string,
    signerId: string,
  ): Promise<{success: boolean; signer: Signer}> {
    return unwrap(
      await apiClient.post<{success: boolean; signer: Signer}>(
        `${BASE}/agreement/${agreementId}/signers/${signerId}/revoke-link`,
        {},
      ),
    );
  },

  async sign(
    agreementId: string,
    signerId: string,
    payload: SignPayload,
  ): Promise<SignatureRoomResponse> {
    return unwrap(
      await apiClient.post<SignatureRoomResponse>(
        `${BASE}/agreement/${agreementId}/signers/${signerId}/sign`,
        payload,
      ),
    );
  },

  getSignerImageUrl(
    agreementId: string,
    signerId: string,
    version?: string | null,
  ): string {
    const params = new URLSearchParams();
    const token = apiClient.getToken();
    if (token) {
      params.append('token', token);
    }
    if (version) {
      params.append('v', version);
    }
    const query = params.toString();
    return `${API_BASE_URL}${BASE}/agreement/${agreementId}/signers/${signerId}/image${
      query ? `?${query}` : ''
    }`;
  },

  getSignedPdfUrl(agreementId: string, version?: string | null): string {
    const params = new URLSearchParams();
    const token = apiClient.getToken();
    if (token) {
      params.append('token', token);
    }
    if (version) {
      params.append('v', version);
    }
    const query = params.toString();
    return `${API_BASE_URL}${BASE}/agreement/${agreementId}/signed-pdf${
      query ? `?${query}` : ''
    }`;
  },

  async regenerateSignedPdf(
    agreementId: string,
  ): Promise<SignatureRoomResponse> {
    return unwrap(
      await apiClient.post<SignatureRoomResponse>(
        `${BASE}/agreement/${agreementId}/finalize`,
        {},
      ),
    );
  },

  getDocumentUrl(doc: SignatureDocument): string {
    const token = apiClient.getToken();
    const tok = token ? `?token=${encodeURIComponent(token)}` : '';
    if (doc.kind === 'version') {
      return `${API_BASE_URL}/api/versions/${doc.id}/download${tok}`;
    }
    return `${API_BASE_URL}/api/pdf/viewer/download/${doc.id}${tok}`;
  },

  async listSaved(): Promise<SavedSignature[]> {
    const response = unwrap(
      await apiClient.get<{success: boolean; signatures: SavedSignature[]}>(
        `${BASE}/saved`,
      ),
    );
    return response.signatures;
  },

  async createSaved(payload: SavedSignatureInput): Promise<SavedSignature> {
    const response = unwrap(
      await apiClient.post<{success: boolean; signature: SavedSignature}>(
        `${BASE}/saved`,
        payload,
      ),
    );
    return response.signature;
  },

  async deleteSaved(id: string): Promise<void> {
    unwrap(
      await apiClient.delete<{success: boolean}>(`${BASE}/saved/${id}`),
    );
  },
};
