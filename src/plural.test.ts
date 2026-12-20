import { describe, expect, it } from 'vitest'
import { countNoun } from './plural'

describe('countNoun', () => {
  it('uses every Arabic category', () => {
    expect(countNoun('ar', 'items', 0)).toBe('لا أصناف')
    expect(countNoun('ar', 'items', 1)).toBe('صنف واحد')
    expect(countNoun('ar', 'items', 2)).toBe('صنفان')
    expect(countNoun('ar', 'items', 3)).toBe('3 أصناف')
    expect(countNoun('ar', 'items', 10)).toBe('10 أصناف')
    expect(countNoun('ar', 'items', 11)).toBe('11 صنفاً')
    expect(countNoun('ar', 'items', 99)).toBe('99 صنفاً')
    expect(countNoun('ar', 'items', 100)).toBe('100 صنف')
    expect(countNoun('ar', 'items', 101)).toBe('101 صنف')
  })

  it('covers the other nouns the dashboard counts', () => {
    expect(countNoun('ar', 'orders', 1)).toBe('طلب واحد')
    expect(countNoun('ar', 'orders', 7)).toBe('7 طلبات')
    expect(countNoun('ar', 'staff', 1)).toBe('موظف واحد')
    expect(countNoun('ar', 'staff', 4)).toBe('4 موظفون')
    expect(countNoun('ar', 'permissions', 1)).toBe('صلاحية واحدة')
    expect(countNoun('ar', 'permissions', 30)).toBe('30 صلاحية')
  })

  it('keeps English singular and plural', () => {
    expect(countNoun('en', 'items', 0)).toBe('0 items')
    expect(countNoun('en', 'items', 1)).toBe('1 item')
    expect(countNoun('en', 'items', 7)).toBe('7 items')
    expect(countNoun('en', 'orders', 1)).toBe('1 order')
    expect(countNoun('en', 'staff', 1)).toBe('1 staff member')
  })

  it('survives a broken count', () => {
    expect(countNoun('ar', 'items', Number.NaN)).toBe('لا أصناف')
    expect(countNoun('en', 'items', -3)).toBe('3 items')
  })
})
