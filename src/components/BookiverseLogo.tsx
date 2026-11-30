import './BookiverseLogo.css';

interface BookiverseLogoProps {
  compact?: boolean;
  showTagline?: boolean;
}

export function BookiverseLogo({
  compact = false,
  showTagline = false,
}: BookiverseLogoProps) {
  return (
    <span className="bookiverse-logo">
      <span className="bookiverse-logo__mark" aria-hidden="true">
        <svg viewBox="0 0 40 40" fill="none" className="bookiverse-logo__svg">
          <rect
            x="2"
            y="2"
            width="36"
            height="36"
            rx="11"
            fill="#E3ECE5"
            stroke="#76947D"
            strokeOpacity="0.45"
            strokeWidth="1.5"
          />
          <path
            d="M10 14.5C10 13.1193 11.1193 12 12.5 12H18C19.1046 12 20 12.8954 20 14V28.5C20 27.3954 19.1046 26.5 18 26.5H12C10.8954 26.5 10 25.6046 10 24.5V14.5Z"
            fill="#FFFDF9"
            stroke="#344D40"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M30 14.5C30 13.1193 28.8807 12 27.5 12H22C20.8954 12 20 12.8954 20 14V28.5C20 27.3954 20.8954 26.5 22 26.5H28C29.1046 26.5 30 25.6046 30 24.5V14.5Z"
            fill="#F3E4CC"
            stroke="#344D40"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M20 9.5C21.6 7.8 23.8 7.6 25 8.8C24.1 10.7 22 11.4 20 11.4C18 11.4 15.9 10.7 15 8.8C16.2 7.6 18.4 7.8 20 9.5Z"
            fill="#76947D"
          />
          <circle cx="30.5" cy="9.5" r="1.6" fill="#76947D" />
        </svg>
      </span>
      <span className="bookiverse-logo__text">
        <span
          className={`bookiverse-logo__wordmark${
            compact ? ' bookiverse-logo__wordmark--compact' : ''
          }`}
        >
          Booki<span className="bookiverse-logo__accent">verse</span>
        </span>
        {showTagline && (
          <span className="bookiverse-logo__tagline">
            책 속 인물과 만나는 나만의 독서 공간
          </span>
        )}
      </span>
    </span>
  );
}

