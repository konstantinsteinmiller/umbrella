import { describe, expect, it } from 'vitest'
// @ts-expect-error a plain .mjs build script without types
import { currentRevision } from '../scripts/revision.mjs'

describe('the deploy\'s current revision', () => {
  const gdd = '## Revision 1\n· a\n\n## Revision 2\n· b\n\n## Revision 3\n'
  it('is the highest revision with content', () => {
    expect(currentRevision(gdd)).toBe(2)
  })
  it('is the pinned one when GDD.md pins it', () => {
    expect(currentRevision('<!-- current revision: 1 -->\n' + gdd)).toBe(1)
  })
})
