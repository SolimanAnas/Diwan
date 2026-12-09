import type { Metadata } from 'next';
import { DailyView } from './daily-view';

export const metadata: Metadata = {
  title: 'بيت اليوم وشاعر اليوم وأكمل البيت',
  description: 'بيت اليوم من الشعر العربي الموثّق، وشاعر اليوم، وتحدّي أكمل البيت اليومي.',
};

export default function DailyPage() {
  return <DailyView />;
}
