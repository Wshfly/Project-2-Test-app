import { useEffect, useMemo, useState } from 'react'
import './App.css'
import {
  calculateManpower,
  calculateMorale,
  calculateRange,
  calculateReloadTime,
  calculateAccuracy,
  calculateCharge,
  calculateMelee,
  calculateStamina,
  calculateMovement,
} from './statCalculations'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000'
const ITEM_SLOT_COUNT = 8
const EMPTY_ITEM_SLOTS = Array(ITEM_SLOT_COUNT).fill('')
const FACTION_CODES = new Set(['AUS', 'FRA', 'GBR', 'PRU', 'RUS'])

const NON_STAT_PROPERTIES = new Set([
  'ID',
  'Name',
  'Description',
  'InventoryIconID',
  'BustIconID',
  'Price',
  'UnitTypeAllowed',
  'UnitTypeFlag',
  'Rarity',
  'Quality',
  'ItemType',
  'UseableByAI',
  'BaseInheritance',
  'Variables',
  'ItemGenerationData',
])

function formatLabel(value = '') {
  return String(value)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .map((word) => {
      if (FACTION_CODES.has(word)) return word
      return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
    })
    .join(' ')
}

function displayName(record) {
  if (record?.id) return formatLabel(record.id)

  const rawName = record?.name || record?.Name

  if (typeof rawName === 'string' && rawName.includes('/')) {
    const parts = rawName.split('/')
    const identifier =
      parts[0] === 'Units' && parts[1] === 'Name'
        ? parts[parts.length - 1]
        : parts[1]

    return formatLabel(identifier || record.id || record.ID)
  }

  return rawName || formatLabel(record?.id || record?.ID || 'Unknown')
}

function formatNumber(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return '—'
  return Number.isInteger(number) ? String(number) : number.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')
}

function recordEffects(record) {
  const effects = []

  for (const variable of record?.Variables || []) {
    if (variable && typeof variable.Variable === 'string' && Number.isFinite(Number(variable.Value))) {
      effects.push({ label: formatLabel(variable.Variable), value: Number(variable.Value) })
    }
  }

  for (const [key, value] of Object.entries(record || {})) {
    if (!NON_STAT_PROPERTIES.has(key) && typeof value === 'number') {
      effects.push({ label: formatLabel(key), value })
    }
  }

  for (const [key, value] of Object.entries(record?.MeleeComponentData || {})) {
    if (typeof value === 'number') {
      effects.push({ label: formatLabel(key), value })
    }
  }

  return effects
}

function optionLabel(record) {
  const details = [record.Quality, record.ItemType]
    .filter(Boolean)
    .map(formatLabel)
    .join(' · ')

  return details ? `${displayName(record)} — ${details}` : displayName(record)
}

function StatRow({ name, base, total, scale = 100, suffix = '', lowerIsBetter = false }) {
  const difference = total - base
  const isPositive = lowerIsBetter ? difference < 0 : difference > 0
  const isNegative = lowerIsBetter ? difference > 0 : difference < 0

  const baseWidth = Math.max(
    0,
    Math.min(100, (Math.abs(base) / scale) * 100),
  )

  const totalWidth = Math.max(
    0,
    Math.min(100, (Math.abs(total) / scale) * 100),
  )

  return (
    <div className="stat-row">
      <div className="stat-heading">
        <span>{formatLabel(name)}</span>
        <span className={`stat-change ${isPositive ? 'is-positive' : ''} ${isNegative ? 'is-negative' : ''}`}>
          {difference > 0 ? '+' : ''}{formatNumber(difference)}{suffix && ` ${suffix}`}
        </span>
      </div>
      <div className="stat-values">
        <span>Base <strong>{formatNumber(base)}{suffix && ` ${suffix}`}</strong></span>
        <span>Total <strong>{formatNumber(total)}{suffix && ` ${suffix}`}</strong></span>
      </div>
      <div className="stat-bars" aria-hidden="true">
        <div className="stat-bar-line">
          <span>Base</span>
          <div className="stat-track"><i className="base-bar" style={{ width: `${baseWidth}%` }} /></div>
        </div>
        <div className="stat-bar-line">
          <span>With items</span>
          <div className="stat-track"><i className="total-bar" style={{ width: `${totalWidth}%` }} /></div>
        </div>
      </div>
    </div>
  )
}

function EquipmentEffects({ equipment }) {
  const effects = recordEffects(equipment.record)

  return (
    <article className="equipped-card">
      <div className="equipped-title">
        <span className="slot-tag">{equipment.slot}</span>
        <strong>{displayName(equipment.record)}</strong>
      </div>
      {effects.length > 0 ? (
        <div className="effect-tags">
          {effects.map((effect, index) => (
            <span className="effect-tag" key={`${effect.label}-${index}`}>
              {effect.label} <b>{effect.value > 0 ? '+' : ''}{formatNumber(effect.value)}</b>
            </span>
          ))}
        </div>
      ) : (
        <p className="quiet-note">No numeric properties listed in the data.</p>
      )}
    </article>
  )
}

function getUnitFamily(unitType = '') { // Returns a simplified unit family name based on the unitType string
  if (unitType.includes('INFANTRY')) return 'Infantry' // Unit type Infantry, includes Light Infantry later
  if (unitType.includes('CAVALRY')) return 'Cavalry' // Unit Type Cavalry
  if (unitType.includes('ARTILLERY')) return 'Artillery' // the Arty
  return null
}

const allowedFamilies = { // the 5 Allowed units,
  Infantry: ['Infantry'],
  Cavalry: ['Cavalry'],
  Artillery: ['Artillery'],
  InfantryAndCavalry: ['Infantry', 'Cavalry'],
  InfantryAndArtillery: ['Infantry', 'Artillery'],
}

function canEquipItem(item, unit) {
  const family = getUnitFamily(unit.unitType) // Get the unit's family based on its unitType

  const familyMatches =
    item.UnitTypeAllowed === 'All' || // If the item is allowed for all unit types, return true
    (allowedFamilies[item.UnitTypeAllowed] || []).includes(family)

  if (!familyMatches) return false // The unit's family does not match, check for Light infantry

  if (item.UnitTypeFlag === 'ANY') return true // Any unit can equip this item
  if (item.UnitTypeFlag === 'LIGHT_INFANTRY') { // Only light infantry can equip this item
    return unit.unitType === 'LIGHT_INFANTRY'
  }

    return false
}

function App() {
  const [catalog, setCatalog] = useState(null)
  const [loadError, setLoadError] = useState('')
  const [unitId, setUnitId] = useState('')
  const [unitSearch, setUnitSearch] = useState('')
  const [itemIds, setItemIds] = useState(EMPTY_ITEM_SLOTS)
  const [rangedWeaponId, setRangedWeaponId] = useState('')
  const [meleeWeaponId, setMeleeWeaponId] = useState('')

  useEffect(() => {
    let isActive = true

    async function fetchCatalog() {
      try {
        const response = await fetch(`${API_BASE_URL}/api/catalog`)
        if (!response.ok) {
          throw new Error(`The API returned HTTP ${response.status}.`)
        }

        const data = await response.json()
        if (!isActive) return
        setCatalog(data)
        setLoadError('')
      } catch (error) {
        if (!isActive) return
        setLoadError(
          `Could not load game data from ${API_BASE_URL}. Start the FastAPI server and refresh this page. ${error.message}`,
        )
      }
    }

    fetchCatalog()
    return () => {
      isActive = false
    }
  }, [])

  const activeUnitId = unitId || catalog?.units[0]?.id || ''
  const selectedUnit = catalog?.units.find((unit) => unit.id === activeUnitId)

  const visibleUnits = useMemo(() => {
    const query = unitSearch.trim().toLowerCase()
    const matches = (catalog?.units || [])
      .filter((unit) => {
        const searchableText = `${displayName(unit)} ${unit.faction || ''} ${unit.unitType || ''}`.toLowerCase()
        return searchableText.includes(query)
      })
      .sort((left, right) => displayName(left).localeCompare(displayName(right)))
    const currentUnit = catalog?.units.find((unit) => unit.id === activeUnitId)

    if (currentUnit && !matches.some((unit) => unit.id === currentUnit.id)) {
      return [currentUnit, ...matches]
    }
    return matches
  }, [catalog, unitSearch, activeUnitId])

  const equipmentById = useMemo(() => {
    const allEquipment = [
      ...(catalog?.items || []),
      ...(catalog?.rangedWeapons || []),
      ...(catalog?.meleeWeapons || []),
    ]
    return new Map(allEquipment.map((record) => [record.ID, record]))
  }, [catalog])

  const selectedItems = useMemo(
    () => itemIds.map((id) => equipmentById.get(id)).filter(Boolean),
    [itemIds, equipmentById],
  )

  const selectedEquipment = useMemo(() => {
    const generalItems = itemIds
      .map((id, index) => ({ record: equipmentById.get(id), slot: `Item ${index + 1}`, key: `item-${index}` }))
      .filter((entry) => entry.record)
    const rangedWeapon = equipmentById.get(rangedWeaponId)
    const meleeWeapon = equipmentById.get(meleeWeaponId)

    if (rangedWeapon) generalItems.push({ record: rangedWeapon, slot: 'Ranged', key: 'ranged' })
    if (meleeWeapon) generalItems.push({ record: meleeWeapon, slot: 'Melee', key: 'melee' })
    return generalItems
  }, [itemIds, rangedWeaponId, meleeWeaponId, equipmentById])

  const stats = useMemo(() => {
    if (!selectedUnit) return []
    const manpower = calculateManpower(selectedUnit)
    const morale = calculateMorale(selectedUnit, selectedEquipment)
    const rangedWeapon = equipmentById.get(rangedWeaponId)
    const range = calculateRange(rangedWeapon, selectedEquipment)
    const reloadTime = calculateReloadTime(selectedUnit, rangedWeapon, selectedEquipment)
    const accuracy = calculateAccuracy(selectedUnit, rangedWeapon, selectedEquipment)
    const charge = calculateCharge(selectedUnit, selectedEquipment)
    const melee = calculateMelee(selectedUnit, selectedEquipment)
    const stamina = calculateStamina(selectedUnit, selectedEquipment)
    const movement = calculateMovement(selectedUnit, selectedEquipment)

    const totals = { ...selectedUnit.baseStats }
    for (const { record: item } of selectedEquipment) {
      for (const variable of item.Variables || []) {
        if (!variable || typeof variable.Variable !== 'string') continue
        const amount = Number(variable.Value)
        if (!Number.isFinite(amount)) continue
        totals[variable.Variable] = (Number(totals[variable.Variable]) || 0) + amount
      }
    }

    const otherStats = Object.entries(totals)
  .filter(([name, value]) =>
    name !== 'Morale' &&
    name !== 'MaxRange' &&
    name !== 'RangedSkill' &&
    name !== 'Accuracy' &&
    name !== 'ReloadSkill' &&
    name !== 'ChargeBonus' &&
    name !== 'ChargeDamage' &&
    name !== 'MeleeSkill' &&
    name !== 'MeleeDamage' &&
    name !== 'FatigueSkill' &&
    name !== 'Stamina' &&
    name !== 'MoveSpeed' &&
    name !== 'WalkSpeed' &&
    name !== 'SprintSpeed' &&
    typeof value === 'number' &&
    Number.isFinite(value),
  )
  .sort(([left], [right]) => left.localeCompare(right))
  .map(([name, total]) => ({
    name,
    base: Number(selectedUnit.baseStats[name]) || 0,
    total,
  }))

return [
  {
    name: 'Manpower',
    base: manpower,
    total: manpower,
    scale: 2000,
  },
  {
  name: 'Morale',
  base: selectedUnit.baseStats.Morale,
  total: morale,
  },
  {
  name: 'Range',
  base: rangedWeapon?.Range || 0,
  total: range,
    scale: 500,
  },
  ...(reloadTime
    ? [{
        name: 'Reload Time',
        base: reloadTime.base,
        total: reloadTime.total,
        suffix: 's',
        lowerIsBetter: true,
      }]
    : []),
  {
  name: 'Accuracy',
  base: Number(selectedUnit.baseStats.RangedSkill) || 0,
  total: accuracy,
  },
  {
    name: 'Charge',
    base: Number(selectedUnit.baseStats.ChargeBonus) || 0,
    total: charge,
  },
  {
    name: 'Melee',
    base: Number(selectedUnit.baseStats.MeleeSkill) || 0,
    total: melee,
  },
  {
    name: 'Stamina',
    base: Number(selectedUnit.baseStats.FatigueSkill) || 0,
    total: stamina,
  },
  {
    name: 'Walk Speed',
    base: Number(selectedUnit.baseStats.WalkSpeed) || 0,
    total: movement.walk,
  },
  {
    name: 'Sprint Speed',
    base: Number(selectedUnit.baseStats.SprintSpeed) || 0,
    total: movement.sprint,
  },
  ...otherStats,
]
  }, [selectedUnit, selectedEquipment, rangedWeaponId, equipmentById])

  const firstColumnNames = new Set(['Morale', 'Range', 'Reload Time', 'Accuracy'])
const secondColumnNames = new Set([
  'Melee',
  'Charge',
  'Stamina',
  'Walk Speed',
  'Sprint Speed',
])



const firstColumnStats = stats.filter((stat) => firstColumnNames.has(stat.name))
const secondColumnStats = stats.filter((stat) => secondColumnNames.has(stat.name))

const manpowerStat = stats.find((stat) => stat.name === 'Manpower')
const additionalStats = stats.filter(
  (stat) =>
    stat.name !== 'Manpower' &&
    !firstColumnNames.has(stat.name) &&
    !secondColumnNames.has(stat.name),
)



  const modifierCount = selectedEquipment.reduce(
    (count, { record }) => count + (record.Variables || []).length,
    0,
  )

  function updateItemSlot(index, value) {
    setItemIds((current) => current.map((itemId, slotIndex) => (slotIndex === index ? value : itemId)))
  }

  function getAvailableItemsForSlot(slotIndex) { // Returns a filtered list of items that can be equipped in the specified slot index
  const usedTypes = new Set()

  itemIds.forEach((id, index) => {
    if (index === slotIndex) return

    const selectedItem = equipmentById.get(id)
    if (selectedItem?.ItemType) {
      usedTypes.add(selectedItem.ItemType)
    }
  })

  return catalog.items.filter((item) => {
    const compatible = canEquipItem(item, selectedUnit)
    const typeIsAvailable =
      !usedTypes.has(item.ItemType) || item.ID === itemIds[slotIndex]

    return compatible && typeIsAvailable
  })
}

  function selectUnit(nextUnitId) {
    setUnitId(nextUnitId)
    const unit = catalog.units.find((entry) => entry.id === nextUnitId)
    const availableItemIds = new Set(catalog.items.map((item) => item.ID))
    const startingItems = (unit?.defaultItemIds || [])
      .filter((id) => availableItemIds.has(id))
      .slice(0, ITEM_SLOT_COUNT)

    setItemIds([...startingItems, ...Array(ITEM_SLOT_COUNT - startingItems.length).fill('')])
    setRangedWeaponId('')
    setMeleeWeaponId('')
  }

  if (loadError) {
    return (
      <main className="app-shell error-shell">
        <div className="error-card">
          <span className="eyebrow">MASTER OF COMMAND · UNIT VIEWER</span>
          <h1>Game data unavailable</h1>
          <p>{loadError}</p>
          <button className="primary-button" onClick={() => window.location.reload()} type="button">
            Try again
          </button>
        </div>
      </main>
    )
  }

  if (!catalog) {
    return (
      <main className="app-shell loading-shell">
        <div className="loading-mark" aria-hidden="true">M</div>
        <p>Loading unit and equipment records…</p>
      </main>
    )
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Master of Command Unit Viewer home">
          <span className="brand-mark">M</span>
          <span className="brand-name">MASTER <b>OF</b> COMMAND</span>
        </a>
        <div className="topbar-status"><span className="status-dot" /> DATA LINK ACTIVE</div>
      </header>

      <section className="page-intro">
        <div>
          <p className="eyebrow">FIELD MANUAL · LOADOUT WORKSHOP</p>
          <h1>Unit Viewer</h1>
          <p className="intro-copy">Select a unit, outfit its slots, and compare the resulting attributes.</p>
        </div>
        <div className="catalog-count">
          <span>{catalog.units.length}</span> units available
        </div>
      </section>

      <div className="workspace-grid">
        <section className="panel loadout-panel" aria-labelledby="loadout-heading">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">01 · BUILD YOUR UNIT</p>
              <h2 id="loadout-heading">Loadout</h2>
            </div>
            <span className="panel-count">{selectedItems.length}/8 ITEMS</span>
          </div>

          <div className="unit-picker">
            <label className="field-label" htmlFor="unit-search">Find a unit</label>
            <input
              id="unit-search"
              onChange={(event) => setUnitSearch(event.target.value)}
              placeholder="Search by name, faction, or type"
              type="search"
              value={unitSearch}
            />
            <label className="visually-hidden" htmlFor="unit-select">Select unit</label>
            <select id="unit-select" onChange={(event) => selectUnit(event.target.value)} value={activeUnitId}>
              {visibleUnits.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {displayName(unit)} · {unit.faction || 'Unknown faction'}
                </option>
              ))}
              {visibleUnits.length === 0 && <option value="">No matching units</option>}
            </select>
          </div>

          {selectedUnit && (
            <div className="unit-identity">
              <div className="unit-crest" aria-hidden="true">{(selectedUnit.faction || '?').slice(0, 3)}</div>
              <div>
                <h3>{displayName(selectedUnit)}</h3>
                <p>{formatLabel(selectedUnit.unitType || 'Unit')} <span>·</span> {selectedUnit.branch || selectedUnit.faction}</p>
              </div>
            </div>
          )}
        {manpowerStat && <StatRow {...manpowerStat} />}
          

          
        </section>

        <section className="panel weapon-panel ranged-weapon-panel" aria-label="Ranged weapon">
  <div className="weapon-slot">
    <div className="section-rule"><span>RANGED WEAPON</span><span>1 SLOT</span></div>
    <label className="visually-hidden" htmlFor="ranged-weapon">
      Select ranged weapon
    </label>
    <select
      id="ranged-weapon"
      onChange={(event) => setRangedWeaponId(event.target.value)}
      value={rangedWeaponId}
    >
      <option value="">No weapon selected</option>
      {catalog.rangedWeapons
        .filter((weapon) => canEquipItem(weapon, selectedUnit))
        .map((weapon, index) => (
          <option key={`${weapon.ID}-${index}`} value={weapon.ID}>
            {optionLabel(weapon)}
          </option>
        ))}
    </select>
  </div>
</section>

<section className="panel weapon-panel melee-weapon-panel" aria-label="Melee weapon">
  <div className="weapon-slot">
    <div className="section-rule"><span>MELEE WEAPON</span><span>1 SLOT</span></div>
    <label className="visually-hidden" htmlFor="melee-weapon">
      Select melee weapon
    </label>
    <select
      id="melee-weapon"
      onChange={(event) => setMeleeWeaponId(event.target.value)}
      value={meleeWeaponId}
    >
      <option value="">No weapon selected</option>
      {catalog.meleeWeapons
        .filter((weapon) => canEquipItem(weapon, selectedUnit))
        .map((weapon, index) => (
          <option key={`${weapon.ID}-${index}`} value={weapon.ID}>
            {optionLabel(weapon)}
          </option>
        ))}
    </select>
  </div>
</section>

        <aside className="panel results-panel" aria-labelledby="results-heading">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">02 · ATTRIBUTE SUMMARY</p>
              <h2 id="results-heading">Unit stats</h2>
            </div>
            <span className="result-seal" aria-hidden="true">◆</span>
          </div>

          {selectedUnit ? (
            <>
              <div className="result-unit">
                <span>SELECTED FORMATION</span>
                <strong>{displayName(selectedUnit)}</strong>
                <small>{selectedUnit.faction || 'Faction not listed'} · {formatLabel(selectedUnit.unitType || 'Unit')}</small>
              </div>

              <div className="stat-legend">
                <span>BASE</span>
                <span>FINAL</span>
                <span>{modifierCount} ITEM MODIFIERS</span>
              </div>

<div className="stats-columns">
  <div className="stats-column">
    {firstColumnStats.map((stat) => <StatRow key={stat.name} {...stat} />)}
  </div>
  <div className="stats-column">
    {secondColumnStats.map((stat) => <StatRow key={stat.name} {...stat} />)}
  </div>
</div>

{additionalStats.length > 0 && (
  <div className="stats-list">
    {additionalStats.map((stat) => <StatRow key={stat.name} {...stat} />)}
  </div>
)}


              <section className="effects-section">
                <div className="section-rule"><span>EQUIPPED EFFECTS</span><span>{selectedEquipment.length} SELECTED</span></div>
                {selectedEquipment.length > 0 ? (
                  <div className="equipped-list">
                    {selectedEquipment.map((equipment) => (
                      <EquipmentEffects equipment={equipment} key={equipment.key} />
                    ))}
                  </div>
                ) : (
                  <p className="quiet-note">Choose equipment to see its listed effects here.</p>
                )}
              </section>
            </>
          ) : (
            <div className="empty-state">Choose a unit to view its base attributes.</div>
          )}
        </aside>
      </div>

      <section className="panel equipment-panel" aria-label="General equipment">
      <div className="section-rule"><span>GENERAL EQUIPMENT</span><span>UP TO 8</span></div>
          <div className="item-slots">
            {EMPTY_ITEM_SLOTS.map((_, index) => (
              <div className="item-slot" key={index}>
                <label htmlFor={`item-slot-${index}`}>ITEM SLOT {String(index + 1).padStart(2, '0')}</label>
                <select
                  id={`item-slot-${index}`}
                  onChange={(event) => updateItemSlot(index, event.target.value)}
                  value={itemIds[index] || ''}
                >
                  <option value="">Empty slot</option> 
                  {getAvailableItemsForSlot(index).map((item, itemIndex) => ( // Filter the available items for this slot and create an option for each
                <option key={`${item.ID}-${itemIndex}`} value={item.ID}> 
                  {optionLabel(item)}
                </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

      </section>

      <footer className="app-footer">
        <p>Item <code>Variables</code> are added to the unit’s base attributes. Other equipment properties are shown separately until their calculation rules are defined.</p>
        <span>COMMAND DESK · MVP</span>
      </footer>
    </main>
  )
}

export default App
