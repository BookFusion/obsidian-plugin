import { describe, expect, test } from 'vitest'
import { DoublyLinkedList, replaceBlock, wrapWithMagicComment } from 'src/utils'

describe('replaceBlock', () => {
  test('replaces only the block with the given id', () => {
    const text = wrapWithMagicComment('a', 'Old a') + wrapWithMagicComment('b', 'Old b')

    expect(replaceBlock(text, 'b', 'New b')).toBe(wrapWithMagicComment('a', 'Old a') + wrapWithMagicComment('b', 'New b'))
  })

  test('inserts special replacement patterns as is', () => {
    expect(replaceBlock(wrapWithMagicComment('a', 'Old'), 'a', "$& $1 $'")).toBe(wrapWithMagicComment('a', "$& $1 $'"))
  })

  test('returns the text unchanged when there is no such block', () => {
    expect(replaceBlock('Text', 'a', 'New')).toBe('Text')
  })
})

describe('DoublyLinkedList', () => {
  test('keeps the order of inserted values', () => {
    const list = new DoublyLinkedList<number>()
    const node = list.append(3)

    list.append(5)
    list.insertBefore(node, 1)
    list.insertBefore(node, 2)
    list.insertAfter(node, 4)
    list.append(6)

    expect([...list]).toEqual([1, 2, 3, 4, 5, 6])
  })

  test('can be empty', () => {
    expect([...new DoublyLinkedList<number>()]).toEqual([])
  })
})
