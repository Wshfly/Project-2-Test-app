export function calculateManpower(unit) { // Straight import then man power values, make mods for the skills later
  return unit.manpower
}

export function calculateMorale(unit, selectedEquipment) { // Morale Math
  const baseMorale = unit.baseStats.Morale

  const moraleBonus = selectedEquipment.reduce((total, { record }) => {
    const variableBonus = (record.Variables || [])
      .filter(
        (variable) =>
          variable.Variable === 'Morale' &&
          Number.isFinite(Number(variable.Value)),
      )
      .reduce((sum, variable) => sum + Number(variable.Value), 0)

    const directBonus = Number(record.Morale) || 0

    return total + variableBonus + directBonus
  }, 0)

  return baseMorale + moraleBonus
}


export function calculateRange(rangedWeapon, selectedEquipment) {
  if (!rangedWeapon) return 0

  let rangeMultiplier = 1

  for (const { record } of selectedEquipment) {
    const maxRangeVariables = record.Variables || []

    for (const variable of maxRangeVariables) {
      if (
        variable.Variable === 'MaxRange' &&
        Number.isFinite(Number(variable.Value))
      ) {
        rangeMultiplier *= 1 + Number(variable.Value)
      }
    }

    if (
      record.ItemType === 'MAIN_AMMO' &&
      Number.isFinite(Number(record.Range))
    ) {
      rangeMultiplier *= 1 + Number(record.Range)
    }
  }

  return rangedWeapon.Range * rangeMultiplier
}

export function calculateReloadTime(unit, rangedWeapon, selectedEquipment) {
  if (!rangedWeapon) return null

  const baseReloadTime = Number(rangedWeapon.ReloadTime)
  const baseReloadSkill = Number(unit.baseStats.ReloadSkill) || 0
  const reloadSkillBonus = selectedEquipment.reduce((total, { record }) => {
    const bonus = (record.Variables || [])
      .filter(
        (variable) =>
          variable.Variable === 'ReloadSkill' &&
          Number.isFinite(Number(variable.Value)),
      )
      .reduce((sum, variable) => sum + Number(variable.Value), 0)

    return total + bonus
  }, 0)

  const calculateTime = (reloadSkill) =>
    (baseReloadTime * 1.1) * (1 - reloadSkill / 137.5)

  return {
    base: calculateTime(baseReloadSkill),
    total: calculateTime(baseReloadSkill + reloadSkillBonus),
  }
}

export function calculateAccuracy(unit, rangedWeapon, selectedEquipment) {
  const rangedSkill = Number(unit.baseStats.RangedSkill) || 0
  let bonus = 0

  for (const { record } of selectedEquipment) {
    if (!record) continue

    // Avoid counting the ranged weapon twice.
    if (rangedWeapon && record.ID === rangedWeapon.ID) continue

    if (
      record.ItemType === 'MAIN_AMMO' &&
      Number.isFinite(Number(record.Accuracy))// check if valid number
    ) {
      bonus += Number(record.Accuracy)// add ammo accuracy
    }

    for (const variable of record.Variables || []) {
      if (
        variable.Variable === 'Accuracy' &&   // check if valid number
        Number.isFinite(Number(variable.Value))// check if valid number
      ) {
        bonus += Number(variable.Value)// add accuracy from variable
      }
    }
  }

  const weaponAccuracy = Number(rangedWeapon?.Accuracy) || 0// weapon accuracy
  return rangedSkill + (weaponAccuracy*100) + bonus// include all bonuses
}

export function calculateCharge(unit, selectedEquipment) {
  const baseCharge = Number(unit.baseStats.ChargeBonus) || 0
  let bonus = 0

  for (const { record } of selectedEquipment) {
    if (!record) continue

    for (const variable of record.Variables || []) {
      if (
        variable.Variable === 'ChargeDamage' &&
        Number.isFinite(Number(variable.Value))
      ) {
        bonus += Number(variable.Value)
      }
    }

    const meleeCharge = record.MeleeComponentData?.ChargeAttackDamage
    if (Number.isFinite(Number(meleeCharge))) {
      bonus += Number(meleeCharge)
    }

    if (Number.isFinite(Number(record.BayonetChargeDamage))) {
      bonus += Number(record.BayonetChargeDamage)
    }
  }

  return baseCharge + bonus
}

export function calculateMelee(unit, selectedEquipment) {
  const baseMelee = Number(unit.baseStats.MeleeSkill) || 0
  let bonus = 0

  for (const { record } of selectedEquipment) {
    if (!record) continue

    for (const variable of record.Variables || []) {
      if (
        (variable.Variable === 'MeleeDamage' ||
          variable.Variable === 'MeleeSkill') &&
        Number.isFinite(Number(variable.Value))
      ) {
        bonus += Number(variable.Value)
      }
    }

    const meleeDamage = record.MeleeComponentData?.MeleeDamage
    if (Number.isFinite(Number(meleeDamage))) {
      bonus += Number(meleeDamage)
    }

    if (Number.isFinite(Number(record.BayonetDamageModifier))) {
      bonus += Number(record.BayonetDamageModifier)
    }
  }

  return baseMelee + bonus
}

export function calculateStamina(unit, selectedEquipment) {
  const baseStamina = Number(unit.baseStats.FatigueSkill) || 0
  let bonus = 0

  for (const { record } of selectedEquipment) {
    if (!record) continue

    for (const variable of record.Variables || []) {
      if (
        variable.Variable === 'Stamina' &&
        Number.isFinite(Number(variable.Value))
      ) {
        bonus += Number(variable.Value)
      }
    }

    if (Number.isFinite(Number(record.Stamina))) {
      bonus += Number(record.Stamina)
    }

    if (Number.isFinite(Number(record.StaminaModifier))) {
      bonus += Number(record.StaminaModifier)
    }
  }

  return baseStamina + bonus
}

export function calculateMovement(unit, selectedEquipment) {
  let multiplierBonus = 0

  for (const { record } of selectedEquipment) {
    if (!record) continue

    for (const variable of record.Variables || []) {
      if (
        variable.Variable === 'MoveSpeed' &&
        Number.isFinite(Number(variable.Value))
      ) {
        multiplierBonus += Number(variable.Value)
      }
    }
  }

  const walkSpeed = Number(unit.baseStats.WalkSpeed) || 0
  const sprintSpeed = Number(unit.baseStats.SprintSpeed) || 0

  return {
    walk: walkSpeed + multiplierBonus,
    sprint: sprintSpeed + multiplierBonus,
  }
}