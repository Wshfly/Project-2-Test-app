import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { calculateReloadTime } from './statCalculations.js'

describe('calculateReloadTime', () => {
  it('calculates base and final reload time using equipment reload skill bonuses', () => {
    const unit = { baseStats: { ReloadSkill: 50 } }
    const weapon = { ReloadTime: 36 }
    const selectedEquipment = [
      { record: { Variables: [{ Variable: 'ReloadSkill', Value: 10 }] } },
      { record: { Variables: [{ Variable: 'ReloadSkill', Value: 5 }] } },
    ]

    const reload = calculateReloadTime(unit, weapon, selectedEquipment)

    assert.equal(reload.base, 25.2)
    assert.ok(Math.abs(reload.total - 20.88) < 1e-10)
  })

  it('returns no reload time when no ranged weapon is selected', () => {
    const unit = { baseStats: { ReloadSkill: 50 } }

    assert.equal(calculateReloadTime(unit, null, []), null)
  })
})
