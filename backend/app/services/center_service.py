import json
import unicodedata
from pathlib import Path

from sqlalchemy import inspect
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from app import db
from app.models.center import CenterModel


CENTER_CATALOG_PATH = (
    Path(__file__).resolve().parents[2]
    / 'data'
    / 'centros_publicos_madrid.json'
)


def ensure_center_relations():
    """Add center foreign keys to databases created before the center catalog."""
    inspector = inspect(db.engine)
    table_columns = {
        table_name: {
            column['name']
            for column in inspector.get_columns(table_name)
        }
        for table_name in ('admin_users', 'students')
    }
    changed = False

    for table_name in ('admin_users', 'students'):
        if 'center_id' not in table_columns[table_name]:
            db.session.execute(db.text(
                'ALTER TABLE {} ADD COLUMN center_id INTEGER '
                'REFERENCES centers(id) ON DELETE RESTRICT'.format(table_name)
            ))
            changed = True

    if changed:
        db.session.commit()

    indexes = {
        table_name: {
            index['name']
            for index in inspector.get_indexes(table_name)
        }
        for table_name in ('admin_users', 'students')
    }
    for table_name in ('admin_users', 'students'):
        index_name = 'ix_{}_center_id'.format(table_name)
        if index_name not in indexes[table_name]:
            db.session.execute(db.text(
                'CREATE INDEX IF NOT EXISTS {} ON {} (center_id)'.format(
                    index_name,
                    table_name,
                )
            ))
            changed = True

    if changed:
        db.session.commit()


def normalize_search_text(value):
    normalized = unicodedata.normalize('NFKD', value)
    return ''.join(
        character
        for character in normalized
        if not unicodedata.combining(character)
    ).casefold()


def seed_public_centers():
    """Insert missing official CAM centers without overwriting existing records."""
    with CENTER_CATALOG_PATH.open(encoding='utf-8') as catalog_file:
        catalog = json.load(catalog_file)

    codes = [entry['official_code'] for entry in catalog]
    existing_codes = {
        code
        for (code,) in db.session.query(CenterModel.official_code).filter(
            CenterModel.official_code.in_(codes)
        ).all()
    }
    missing = [
        entry for entry in catalog
        if entry['official_code'] not in existing_codes
    ]

    if not missing:
        return len(catalog)

    try:
        db.session.bulk_insert_mappings(CenterModel, missing)
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        existing_after_conflict = {
            code
            for (code,) in db.session.query(CenterModel.official_code).filter(
                CenterModel.official_code.in_(codes)
            ).all()
        }
        if existing_after_conflict != set(codes):
            raise
    except SQLAlchemyError:
        db.session.rollback()
        raise

    return len(catalog)


def search_public_centers(query, limit=30):
    normalized_query = normalize_search_text(query.strip())
    if not normalized_query:
        return []

    matches = []
    for center in CenterModel.query.all():
        searchable = ' '.join((
            center.official_code,
            center.name,
            center.municipality,
        ))
        if normalized_query in normalize_search_text(searchable):
            matches.append(center)

    matches.sort(key=lambda center: (
        normalize_search_text(center.name),
        normalize_search_text(center.municipality),
        center.official_code,
    ))
    return [center.to_dict() for center in matches[:limit]]
