export function HomeBannerIllustration() {
  return (
    <svg
      viewBox="0 0 320 220"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="home-banner__svg"
      aria-hidden="true"
    >
      {/* Soft organic backdrop */}
      <circle cx="168" cy="112" r="88" fill="#E6EFE8" />
      <circle cx="248" cy="64" r="34" fill="#EAE4F2" fillOpacity="0.8" />
      <circle cx="88" cy="148" r="28" fill="#F3E4CC" fillOpacity="0.85" />

      {/* Stars / Sparkles */}
      <path
        d="M92 44L94.4 50.6L101 53L94.4 55.4L92 62L89.6 55.4L83 53L89.6 50.6L92 44Z"
        fill="#76947D"
      />
      <path
        d="M254 114L255.8 118.8L260.6 120.6L255.8 122.4L254 127.2L252.2 122.4L247.4 120.6L252.2 118.8L254 114Z"
        fill="#58765F"
      />
      <circle cx="218" cy="40" r="3" fill="#76947D" />
      <circle cx="62" cy="96" r="2.5" fill="#76947D" fillOpacity="0.7" />

      {/* Desk / Shelf line */}
      <rect x="46" y="176" width="232" height="10" rx="5" fill="#E1D6C1" />

      {/* Left stacked books */}
      <rect
        x="62"
        y="152"
        width="56"
        height="24"
        rx="5"
        fill="#E3EBF1"
        stroke="#344D40"
        strokeWidth="2"
      />
      <line
        x1="72"
        y1="164"
        x2="106"
        y2="164"
        stroke="#344D40"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeOpacity="0.5"
      />
      <rect
        x="70"
        y="131"
        width="46"
        height="21"
        rx="5"
        fill="#EAE4F2"
        stroke="#344D40"
        strokeWidth="2"
      />

      {/* Center Open Book */}
      <path
        d="M124 88C124 83.5817 127.582 80 132 80H162C166.418 80 170 83.5817 170 88V176C170 171.582 166.418 168 162 168H130C126.686 168 124 165.314 124 162V88Z"
        fill="#FFFDF9"
        stroke="#344D40"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      <path
        d="M216 88C216 83.5817 212.418 80 208 80H178C173.582 80 170 83.5817 170 88V176C170 171.582 173.582 168 178 168H210C213.314 168 216 165.314 216 162V88Z"
        fill="#F3E4CC"
        stroke="#344D40"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* Book page lines */}
      <line
        x1="135"
        y1="100"
        x2="158"
        y2="100"
        stroke="#76947D"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <line
        x1="135"
        y1="112"
        x2="156"
        y2="112"
        stroke="#344D40"
        strokeOpacity="0.35"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <line
        x1="135"
        y1="124"
        x2="152"
        y2="124"
        stroke="#344D40"
        strokeOpacity="0.35"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <line
        x1="182"
        y1="100"
        x2="205"
        y2="100"
        stroke="#76947D"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <line
        x1="182"
        y1="112"
        x2="202"
        y2="112"
        stroke="#344D40"
        strokeOpacity="0.35"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <line
        x1="182"
        y1="124"
        x2="198"
        y2="124"
        stroke="#344D40"
        strokeOpacity="0.35"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Sprout growing from the open book */}
      <path
        d="M170 80V54"
        stroke="#344D40"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M170 62C170 50 183 42 195 45C194 57 183 65 170 62Z"
        fill="#76947D"
        stroke="#344D40"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M170 68C170 57 157 50 147 53C148 64 158 71 170 68Z"
        fill="#A4BFA9"
        stroke="#344D40"
        strokeWidth="2"
        strokeLinejoin="round"
      />

      {/* Right potted plant */}
      <path
        d="M234 150H264L259 176H239L234 150Z"
        fill="#F3E4CC"
        stroke="#344D40"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M249 150V128"
        stroke="#344D40"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M249 140C249 131 260 125 268 128C267 137 258 142 249 140Z"
        fill="#76947D"
        stroke="#344D40"
        strokeWidth="1.8"
      />
      <path
        d="M249 135C249 126 238 121 230 124C231 133 240 137 249 135Z"
        fill="#99B7A0"
        stroke="#344D40"
        strokeWidth="1.8"
      />
    </svg>
  );
}

