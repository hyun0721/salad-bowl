import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import ChartViewToggle from './ChartViewToggle'

function Harness() {
  const [value, setValue] = useState('chart')
  return <ChartViewToggle title="분류" value={value} onChange={setValue} />
}

describe('ChartViewToggle', () => {
  it('moves one indicator while preserving the accessible view choices', async () => {
    render(<Harness />)
    const chart = screen.getByRole('radio', { name: '차트로 보기' })
    const list = screen.getByRole('radio', { name: '목록으로 보기' })
    expect(chart.querySelector('[data-indicator]')).not.toBeNull()
    expect(list.querySelector('[data-indicator]')).toBeNull()
    await userEvent.click(list)
    expect(list).toBeChecked()
    expect(chart.querySelector('[data-indicator]')).toBeNull()
    expect(list.querySelector('[data-indicator]')).not.toBeNull()
  })
})
