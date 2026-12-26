// A painted night landscape in three depth planes, used only as a stand-in
// video frame. Pure SVG: no photo, no external asset. 1080x1920.
export const scene = (id = 's') => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" width="100%" height="100%" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="${id}sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0A0E17"/><stop offset=".38" stop-color="#1A2433"/>
      <stop offset=".58" stop-color="#4A4338"/><stop offset=".68" stop-color="#2A2723"/><stop offset="1" stop-color="#07080B"/>
    </linearGradient>
    <radialGradient id="${id}glow" cx=".66" cy=".55" r=".5">
      <stop offset="0" stop-color="#E3A65A" stop-opacity=".62"/><stop offset=".4" stop-color="#A8703C" stop-opacity=".22"/><stop offset="1" stop-color="#A8703C" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="${id}rock" x1="0" y1="0" x2="1" y2=".4">
      <stop offset="0" stop-color="#11151C"/><stop offset=".7" stop-color="#2B2723"/><stop offset="1" stop-color="#6B4C2F"/>
    </linearGradient>
    <linearGradient id="${id}mist" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#B08A5E" stop-opacity="0"/><stop offset=".55" stop-color="#8B7458" stop-opacity=".34"/><stop offset="1" stop-color="#20242B" stop-opacity="0"/>
    </linearGradient>
    <filter id="${id}paint" x="-5%" y="-5%" width="110%" height="110%">
      <feTurbulence type="fractalNoise" baseFrequency=".012 .02" numOctaves="4" seed="7" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" scale="34" xChannelSelector="R" yChannelSelector="G"/>
    </filter>
    <filter id="${id}soft"><feGaussianBlur stdDeviation="22"/></filter>
  </defs>
  <rect width="1080" height="1920" fill="url(#${id}sky)"/>
  <rect width="1080" height="1920" fill="url(#${id}glow)"/>
  <path filter="url(#${id}soft)" opacity=".8" fill="#2A3240" d="M-60 1190L160 1080 330 1130 560 1040 800 1120 960 1060 1140 1130V1500H-60Z"/>
  <g filter="url(#${id}paint)">
    <path fill="url(#${id}rock)" d="M300 1240L318 1010 346 868 392 806 470 786 610 780 700 796 752 838 772 930 800 1060 836 1240Z"/>
    <path fill="#0C0F14" opacity=".5" d="M300 1240L318 1010 346 868 392 806 430 800 420 900 446 1040 430 1240Z"/>
    <path fill="#0F1217" opacity=".45" d="M520 800L540 940 526 1100 560 1240H600L584 1080 598 930 566 796Z"/>
  </g>
  <rect y="1040" width="1080" height="330" fill="url(#${id}mist)"/>
  <g filter="url(#${id}paint)">
    <path fill="#10141A" d="M-60 1300C80 1230 180 1250 300 1268S520 1220 660 1262 900 1236 1140 1290V1960H-60Z"/>
    <path fill="#080A0E" d="M-60 1470C120 1390 260 1420 420 1452S760 1400 880 1430 1040 1400 1140 1440V1960H-60Z"/>
  </g>
</svg>`;
