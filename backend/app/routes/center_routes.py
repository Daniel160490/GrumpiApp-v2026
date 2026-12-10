from flask import Blueprint, jsonify, request

from app.services.api_errors import APIError
from app.services.center_service import search_public_centers


center_bp = Blueprint('centers', __name__)


@center_bp.route('', methods=['GET'], strict_slashes=False)
def list_centers():
    query = request.args.get('q', '')
    if not isinstance(query, str) or len(query) > 100:
        raise APIError(
            400,
            'VALIDATION_ERROR',
            'q debe ser texto de hasta 100 caracteres.',
        )
    return jsonify({'centers': search_public_centers(query)}), 200
