'use client';
import { useRouter } from 'next/navigation';
import DiscoverView from '@/components/DiscoverView';

export default function DiscoverPage() {
  const router = useRouter();
  return <DiscoverView onBack={() => router.push('/')} />;
}
