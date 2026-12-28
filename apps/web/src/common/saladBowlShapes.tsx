import type { ReactNode } from 'react'

// 로고(public/logo.svg)의 도형. 배열 순서가 그리는 순서(뒤→앞)이고, step이 담기는 순서다.
// 가운데 잎은 마지막에 담기지만 양옆 잎 뒤에 그려야 로고와 같은 모양이 된다.
// oxlint-disable-next-line react/only-export-components
export const PIECES: { id: string; step: number; pour?: boolean; node: ReactNode }[] = [
  { id: 'center', step: 3, node: <path d="M256 252c-38-36-40-104 0-148 40 44 38 112 0 148z" fill="#2f6b4f" /> },
  { id: 'left', step: 0, node: <path d="M244 256c-52 4-100-34-108-92 58-4 102 34 108 92z" fill="#8fcaa8" /> },
  { id: 'right', step: 1, node: <path d="M268 256c52 4 100-34 108-92-58-4-102 34-108 92z" fill="#5fa57f" /> },
  { id: 'tomato', step: 2, node: <circle cx="330" cy="240" r="30" fill="#ef8a6f" /> },
  { id: 'dressing', step: 2, pour: true, node: <path d="M160 214q30-20 60 0t60 0t60 0t60 0" pathLength={1} fill="none" stroke="#f2c14e" strokeWidth="10" strokeLinecap="round" /> },
]

// oxlint-disable-next-line react/only-export-components
export const BOWL = (
  <>
    <path d="M96 244h320c0 88-72 152-160 152S96 332 96 244z" fill="#ffffff" stroke="var(--line)" strokeWidth="6" />
    <rect x="200" y="384" width="112" height="24" rx="12" fill="#ffffff" stroke="var(--line)" strokeWidth="6" />
  </>
)
