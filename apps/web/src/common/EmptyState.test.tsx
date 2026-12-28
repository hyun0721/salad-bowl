import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import EmptyState from './EmptyState'

it('shows why it is empty and one next action, with a decorative icon', () => {
  const { container } = render(<EmptyState icon="search" title={<h2>검색 결과가 없어요.</h2>} description="11월 내 거래에서 찾았어요."
    action={<button type="button">검색어 지우기</button>} />)
  expect(screen.getByRole('heading', { name: '검색 결과가 없어요.' })).toBeInTheDocument()
  expect(screen.getByText('11월 내 거래에서 찾았어요.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '검색어 지우기' })).toBeInTheDocument()
  expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
})
