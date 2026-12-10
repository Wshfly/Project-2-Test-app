import json
import os
from functools import lru_cache
from pathlib import Path
from typing import Any

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware


DATA_DIRECTORY = Path(__file__).resolve().parent / "Data"

# Keep item choices grouped by the slots they can fill in the viewer.
ITEM_FILES = {
    "items": (
        "GenericItems.json",
        "Grenades.json",
        "Deployables.json",
        "MusketAmmos.json",
        "ArtilleryAmmos.json",
    ),
    "rangedWeapons": ("Firearms.json", "Cannons.json"),
    "meleeWeapons": ("MeleeWeapons.json", "Bayonets.json"),
}

app = FastAPI(title="Master of Command Unit Viewer API")

allowed_origins = [
    "http://localhost:5173",
    "http://localhost:3000",
    "http://127.0.0.1:5173",
]
frontend_origin = os.getenv("FRONTEND_ORIGIN", "").strip()
if frontend_origin:
    allowed_origins.append(frontend_origin)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _read_records(file_name: str) -> list[dict[str, Any]]:
    """Read one game-data file and report invalid or missing files clearly."""
    file_path = DATA_DIRECTORY / file_name

    try:
        records = json.loads(file_path.read_text(encoding="utf-8-sig"))
    except FileNotFoundError as error:
        raise RuntimeError(f"Required game-data file was not found: {file_path}") from error
    except json.JSONDecodeError as error:
        raise RuntimeError(f"Game-data file contains invalid JSON: {file_path}") from error

    if not isinstance(records, list) or not all(isinstance(record, dict) for record in records):
        raise RuntimeError(f"Expected a JSON array of objects in: {file_path}")

    return records


def _is_development_unit(unit: dict[str, Any]) -> bool:
    unit_id = str(unit.get("ID", ""))
    unit_name = str(unit.get("Name", ""))
    return unit_id.startswith("TEST_") or unit_name.casefold().startswith("test ")


@lru_cache(maxsize=1)
def load_catalog() -> dict[str, Any]:
    """Load the unit and equipment catalog once when the API first needs it."""
    units = []
    for unit in _read_records("Template_Units.json"):
        if _is_development_unit(unit):
            continue

        base_stats = unit.get("BaseStats")
        if not isinstance(base_stats, dict):
            raise RuntimeError(f"Unit {unit.get('ID', '<unknown>')} has no valid BaseStats object")

        units.append(
            {
                "id": unit.get("ID"),
                "name": unit.get("Name"),
                "faction": unit.get("Faction"),
                "branch": unit.get("Branch"),
                "unitType": unit.get("RawUnitType"),
                "manpower": unit.get("MaxManpower"),
                "baseStats": base_stats,
                # OffHandItems are the unit's real starting items (notably grenades).
                "defaultItemIds": unit.get("OffHandItems") or [],
            }
        )

    equipment: dict[str, list[dict[str, Any]]] = {}
    for slot, file_names in ITEM_FILES.items():
        slot_records = []
        for file_name in file_names:
            for record in _read_records(file_name):
                # Generation weights are not needed to select equipment or show its stats.
                slot_records.append(
                    {
                        key: value
                        for key, value in record.items()
                        if key != "ItemGenerationData"
                    }
                )
        equipment[slot] = slot_records

    return {"units": units, **equipment}


@app.get("/api/health")
def read_health() -> dict[str, str]:
    """A small endpoint to check whether the backend is responding."""
    return {"status": "ok"}


@app.get("/api/catalog")
def read_catalog() -> dict[str, Any]:
    """Return selectable units and equipment for the frontend."""
    return load_catalog()
