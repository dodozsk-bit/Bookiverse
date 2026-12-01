import { useEffect, useRef, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { loadBookCover } from '../../services/bookCoverLookup';
import '../../pages/LibraryPage.css';

export function BookCover({ url, title, isbn, uid }: {
  url?: string;
  title: string;
  isbn?: string;
  uid?: string;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [lookup, setLookup] = useState<{ isbn: string; uid: string; cover: string | null }>();
  const [broken, setBroken] = useState('');
  useEffect(() => {
    const element = frame.current;
    if (!element || url || !isbn || !uid) return;
    let active = true;
    const fetchCover = () => {
      void loadBookCover(uid, isbn).then((cover) => {
        if (active) setLookup({ isbn, uid, cover });
      });
    };
    if (typeof IntersectionObserver === 'undefined') {
      fetchCover();
      return () => { active = false; };
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      fetchCover();
    }, { rootMargin: '120px' });
    observer.observe(element);
    return () => { active = false; observer.disconnect(); };
  }, [url, isbn, uid]);

  const cover = url || (lookup && lookup.isbn === isbn && lookup.uid === uid ? lookup.cover : null);
  return (
    <div className="library-cover" ref={frame}>
      {cover && broken !== cover
        ? <img src={cover} alt={`${title} 표지`} referrerPolicy="no-referrer" loading="lazy" onError={() => setBroken(cover)} />
        : <BookOpen aria-hidden="true" size={36} />}
    </div>
  );
}
