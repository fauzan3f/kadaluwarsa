import type { Metadata } from 'next';
import { SecurityCenterView } from '@/components/views/SecurityCenterView';

export const metadata: Metadata = {
  title: 'Pusat Keamanan, Kebijakan & Audit',
  description:
    'Implementasi Threat Modeling STRIDE, RBAC/ABAC Policy Evaluator, inspeksi OAuth2/OIDC PKCE, enkripsi Web Crypto AES-256-GCM, dan Audit Trail.',
};

export default function SecurityPage() {
  return <SecurityCenterView />;
}
