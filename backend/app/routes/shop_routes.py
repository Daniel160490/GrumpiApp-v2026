from flask import Blueprint, g, jsonify, request

from app.services.api_errors import APIError
from app.services.auth_service import require_roles
from app.services.shop_service import SHOP_ITEMS, get_shop_state, purchase_shop_item


shop_bp = Blueprint('shop', __name__)


@shop_bp.route('/objects', methods=['GET'], strict_slashes=False)
def get_objects():
    return jsonify({'objects': [dict(item) for item in SHOP_ITEMS]}), 200


@shop_bp.route('/', methods=['GET'], strict_slashes=False)
@require_roles('student')
def get_shop():
    student = get_shop_state(g.auth_principal['principal_id'])
    return jsonify({
        'grumpidolares': student.grumpidolares,
        'student': student.to_dict(),
        'items': [dict(item) for item in SHOP_ITEMS],
    }), 200


@shop_bp.route('/purchases', methods=['POST'])
@require_roles('student')
def purchase_item():
    data = request.get_json(silent=True)
    if not isinstance(data, dict) or set(data) != {'item_id'}:
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'El cuerpo debe incluir únicamente item_id.',
        )

    item_id = data['item_id']
    if not isinstance(item_id, str) or not item_id.strip() or len(item_id) > 20:
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'item_id debe ser texto de 1 a 20 caracteres.',
            {'item_id': 'Valor no válido.'},
        )

    student, item = purchase_shop_item(
        g.auth_principal['principal_id'],
        item_id.strip(),
    )
    return jsonify({
        'item': item,
        'grumpidolares': student.grumpidolares,
        'student': student.to_dict(),
    }), 200
