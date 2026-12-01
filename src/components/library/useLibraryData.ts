import { useEffect, useState } from 'react';

export function useLibraryData<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true;
    void load().then(
      (result) => { if (active) setData(result); },
      (failure) => { if (active) setError(failure instanceof Error ? failure.message : '서재를 불러오지 못했어요.'); },
    );
    return () => { active = false; };
  }, [load, version]);
  function reload() { setData(null); setError(''); setVersion((value) => value + 1); }
  return { data, error, reload };
}
