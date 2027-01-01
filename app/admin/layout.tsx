import styles from './workspace.module.css';
import AdminVerification from './AdminVerification';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: 'Admin',
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminVerification><div className={styles.workspace}>{children}</div></AdminVerification>;
}
