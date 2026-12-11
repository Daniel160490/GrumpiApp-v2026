from flask import Blueprint, jsonify

from app.services.shop_service import SHOP_ITEMS


object_bp = Blueprint('objects', __name__)


@object_bp.route('', methods=['GET'], strict_slashes=False)
def list_objects():
    return jsonify({'objects': [dict(item) for item in SHOP_ITEMS]}), 200