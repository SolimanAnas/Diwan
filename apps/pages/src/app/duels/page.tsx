import type { Metadata } from 'next';
import { DuelLobby } from './lobby';

export const metadata: Metadata = {
  title: 'السجال',
  description: 'سجال الأبيات مع خصم افتراضي يجيب من أبيات المكتبة. يعمل على جهازك دون خادم.',
};

export default function DuelsPage() {
  return <DuelLobby />;
}
