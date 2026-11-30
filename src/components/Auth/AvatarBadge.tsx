import { BookOpen, LibraryBig, Sparkles, Sprout } from 'lucide-react';
import { AVATAR_OPTIONS } from '../../constants/avatars';
import type { AvatarId } from '../../types/bookiverse';
import './AvatarBadge.css';

interface AvatarBadgeProps {
  avatarId?: AvatarId;
  size?: 'sm' | 'md' | 'lg';
}

export function AvatarBadge({
  avatarId = 'sprout',
  size = 'md',
}: AvatarBadgeProps) {
  const option =
    AVATAR_OPTIONS.find((item) => item.id === avatarId) ?? AVATAR_OPTIONS[0];
  const iconSize = size === 'sm' ? 18 : size === 'lg' ? 34 : 24;

  const renderIcon = () => {
    switch (option.id) {
      case 'book':
        return <BookOpen size={iconSize} strokeWidth={2} />;
      case 'star':
        return <Sparkles size={iconSize} strokeWidth={2} />;
      case 'owl':
        return <LibraryBig size={iconSize} strokeWidth={2} />;
      case 'sprout':
      default:
        return <Sprout size={iconSize} strokeWidth={2} />;
    }
  };

  return (
    <span
      className={`avatar-badge avatar-badge--${size} avatar-badge--${option.tone}`}
      aria-hidden="true"
    >
      {renderIcon()}
    </span>
  );
}
