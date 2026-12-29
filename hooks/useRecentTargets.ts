import { useCallback, useState } from 'react';

import type { NavTarget } from '@/lib/navigation';
import { loadRecentSearches, recentTargetKey, recentTargets, removeRecentTarget, type RecentSearch } from '@/lib/recentSearches';

export type RecentRemoval = {
  isRemoving: (target: NavTarget) => boolean;
  /** 저장소에서 바로 빼고 줄을 접기 시작한다. */
  remove: (target: NavTarget) => void;
  /** 다 접힌 줄을 목록에서 뺀다. */
  drop: (target: NavTarget) => void;
};

/** 길찾기, 미리보기, 길안내의 지점 목록이 함께 쓰는 최근 지점과 접히며 지워지는 상태(SEARCH-053). */
export function useRecentTargets() {
  const [recents, setRecents] = useState<NavTarget[]>([]);
  const [removing, setRemoving] = useState<ReadonlySet<string>>(new Set());
  const show = useCallback((entries: RecentSearch[]) => {
    setRecents(recentTargets(entries).map((row) => row.target));
    setRemoving(new Set());
  }, []);
  const reload = useCallback(() => loadRecentSearches().then(show), [show]);
  const removal: RecentRemoval = {
    isRemoving: (target) => removing.has(recentTargetKey(target)),
    remove: (target) => {
      setRemoving((current) => new Set(current).add(recentTargetKey(target)));
      void removeRecentTarget(target);
    },
    drop: (target) => {
      const key = recentTargetKey(target);
      setRecents((current) => current.filter((row) => recentTargetKey(row) !== key));
      setRemoving((current) => { const next = new Set(current); next.delete(key); return next; });
    },
  };
  return { recents, removal, show, reload };
}
