import { redirect } from 'next/navigation';

export default function MyLibraryRedirectPage() {
  redirect('/saved');
}
