import { useState } from 'react';
import { BookOpen } from 'lucide-react';
import '../../pages/LibraryPage.css';

export function BookCover({ url, title }: { url?: string; title: string }) {
  const [broken, setBroken] = useState('');
  return (
    <div className="library-cover">
      {url && broken !== url
        ? <img src={url} alt={`${title} 표지`} referrerPolicy="no-referrer" loading="lazy" onError={() => setBroken(url)} />
        : <BookOpen aria-hidden="true" size={36} />}
    </div>
  );
}
