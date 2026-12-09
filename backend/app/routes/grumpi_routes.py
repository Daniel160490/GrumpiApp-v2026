from flask import Blueprint, current_app, jsonify, request
from sqlalchemy.exc import IntegrityError, SQLAlchemyError

from app.services.auth_service import require_roles
from app.models.grumpi import GrumpiModel
from app import db

grumpi_bp = Blueprint('grumpis', __name__)

@grumpi_bp.route('/', methods=['GET'], strict_slashes=False)
def get_grumpis():
    """Obtiene la lista completa de la Grumpidex"""
    grumpis = GrumpiModel.query.order_by(GrumpiModel.n_grumpidex).all()
    return jsonify([g.to_dict() for g in grumpis]), 200

@grumpi_bp.route('/<string:n_grumpidex>', methods=['GET'])
def get_grumpi_by_index(n_grumpidex):
    """Obtiene un Grumpi específico por su número de dex (ej: '001', 'E1')"""
    grumpi = GrumpiModel.query.filter_by(n_grumpidex=n_grumpidex).first()
    if not grumpi:
        return jsonify({"error": "Grumpi no encontrado"}), 404
    return jsonify(grumpi.to_dict()), 200

@grumpi_bp.route('/', methods=['POST'], strict_slashes=False)
@require_roles('profesor', 'admin')
def create_grumpi():
    """Permite al profesor añadir un nuevo Grumpi desde el panel de admin"""
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify({"error": {"code": "VALIDATION_ERROR", "message": "El cuerpo debe ser un objeto JSON."}}), 400

    required_fields = {'nombre', 'PS', 'n_grumpidex', 'clase', 'tipo'}
    missing_fields = required_fields - data.keys()
    if missing_fields:
        return jsonify({
            "error": {
                "code": "VALIDATION_ERROR",
                "message": "Faltan campos requeridos.",
                "details": {"fields": sorted(missing_fields)},
            }
        }), 400

    if (
        not isinstance(data['nombre'], str)
        or not data['nombre'].strip()
        or type(data['PS']) is not int
        or data['PS'] <= 0
        or not isinstance(data['n_grumpidex'], str)
        or not data['n_grumpidex'].strip()
        or len(data['n_grumpidex'].strip()) > 10
        or not isinstance(data['clase'], str)
        or not data['clase'].strip()
        or not isinstance(data['tipo'], str)
        or not data['tipo'].strip()
        or not isinstance(data.get('ataques', []), list)
    ):
        return jsonify({
            "error": {
                "code": "VALIDATION_ERROR",
                "message": "Los campos del Grumpi no tienen un formato válido.",
            }
        }), 400

    try:
        nuevo_grumpi = GrumpiModel(
            nombre=data['nombre'].strip(),
            ps=data['PS'],
            n_grumpidex=data['n_grumpidex'].strip(),
            clase=data['clase'].strip(),
            img_general=data.get('img_general', ''),
            img_conseguir=data.get('img_conseguir', ''),
            descripcion=data.get('descripcion', ''),
            ciclo1=data.get('Ciclo1', ''),
            ciclo2=data.get('Ciclo2', ''),
            ciclo3=data.get('Ciclo3', ''),
            ataques=data.get('ataques', []),
            tipo=data['tipo'].strip()
        )
        db.session.add(nuevo_grumpi)
        db.session.commit()
        return jsonify({"message": "Grumpi creado con éxito", "grumpi": nuevo_grumpi.to_dict()}), 201
    except IntegrityError:
        db.session.rollback()
        return jsonify({
            "error": {
                "code": "CONFLICT",
                "message": "Ya existe un Grumpi con ese número de Grumpidex.",
            }
        }), 409
    except SQLAlchemyError:
        db.session.rollback()
        current_app.logger.exception('No se pudo guardar el Grumpi del catálogo')
        return jsonify({
            "error": {
                "code": "INTERNAL_ERROR",
                "message": "No se pudo guardar el Grumpi.",
            }
        }), 500