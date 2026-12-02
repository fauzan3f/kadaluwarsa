import type { Metadata } from 'next';
import { LoginView } from '@/components/views/LoginView';

export const metadata: Metadata = {
  title: 'Masuk & Profil Akun',
  description:
    'Autentikasi OAuth2 untuk mengakses dashboard monitoring kedaluwarsa, pengelolaan master bahan, dan batch stok UMKM.',
};

export default function LoginPage() {
  return <LoginView />;
}
