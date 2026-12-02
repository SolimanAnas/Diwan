import type { Metadata } from 'next';
import { DuelRoomLoader } from './duel-room';

export const metadata: Metadata = { title: 'سجال' };

export default function DuelPlayPage() {
  return <DuelRoomLoader />;
}
