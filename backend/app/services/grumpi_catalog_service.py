import json
from pathlib import Path

from sqlalchemy.exc import SQLAlchemyError

from app import db
from app.models.grumpi import GrumpiModel


CATALOG_PATH = Path(__file__).resolve().parents[1] / 'data' / 'grumpis_catalog.json'
LEGACY_SEED_DESCRIPTION = 'Grumpi de ejemplo creado por backend/seed.py.'


def seed_grumpi_catalog(force=False):
    """Insert the bundled catalog only when the table is empty."""
    if not force and GrumpiModel.query.count() > 0:
        return GrumpiModel.query.count()

    with CATALOG_PATH.open(encoding='utf-8') as catalog_file:
        catalog = json.load(catalog_file)

    codes = [entry['n_grumpidex'] for entry in catalog]
    existing = {
        grumpi.n_grumpidex: grumpi
        for grumpi in GrumpiModel.query.filter(
            GrumpiModel.n_grumpidex.in_(codes)
        ).all()
    }
    changed = False

    try:
        for entry in catalog:
            grumpi = existing.get(entry['n_grumpidex'])
            if grumpi is None:
                grumpi = GrumpiModel(
                    trainer_id=0,
                    nombre=entry['nombre'],
                    ps=entry['PS'],
                    n_grumpidex=entry['n_grumpidex'],
                    clase=entry['clase'],
                    tipo=entry['tipo'],
                    img_general=entry['img_general'],
                    img_conseguir=entry['img_conseguir'],
                    descripcion=None,
                    ciclo1=None,
                    ciclo2=None,
                    ciclo3=None,
                    ataques=[],
                )
                db.session.add(grumpi)
                existing[entry['n_grumpidex']] = grumpi
                changed = True
            elif grumpi.descripcion == LEGACY_SEED_DESCRIPTION:
                grumpi.nombre = entry['nombre']
                grumpi.ps = entry['PS']
                grumpi.clase = entry['clase']
                grumpi.tipo = entry['tipo']
                grumpi.img_general = entry['img_general']
                grumpi.img_conseguir = entry['img_conseguir']
                grumpi.descripcion = None
                grumpi.ciclo1 = None
                grumpi.ciclo2 = None
                grumpi.ciclo3 = None
                grumpi.ataques = []
                changed = True

        if changed:
            db.session.commit()
    except SQLAlchemyError:
        db.session.rollback()
        raise

    return len(catalog)
