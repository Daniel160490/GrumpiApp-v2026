import base64
import binascii
from io import BytesIO

from PIL import Image, UnidentifiedImageError

from app.services.api_errors import APIError


MAX_IMAGE_BYTES = 2 * 1024 * 1024
MAX_REQUEST_BYTES = 6 * 1024 * 1024
_MIME_TYPES = {
    'JPEG': 'image/jpeg',
    'PNG': 'image/png',
    'GIF': 'image/gif',
    'WEBP': 'image/webp',
}


def image_data_uri(data):
    if not data or len(data) > MAX_IMAGE_BYTES:
        raise APIError(400, 'VALIDATION_ERROR', 'Cada imagen debe ocupar entre 1 byte y 2 MiB.')
    try:
        with Image.open(BytesIO(data)) as image:
            mime_type = _MIME_TYPES.get(image.format)
            if (
                mime_type is None or image.width > 4096 or image.height > 4096
                or image.width * image.height > 16000000
            ):
                raise APIError(400, 'VALIDATION_ERROR', 'Formato o dimensiones de imagen no válidos.')
            image.verify()
        with Image.open(BytesIO(data)) as image:
            image.load()
    except (UnidentifiedImageError, OSError, SyntaxError, ValueError, Image.DecompressionBombError):
        raise APIError(400, 'VALIDATION_ERROR', 'El archivo no es una imagen válida.')
    return 'data:{};base64,{}'.format(mime_type, base64.b64encode(data).decode('ascii'))


def validate_image_reference(value):
    if not isinstance(value, str) or not value.strip():
        raise APIError(400, 'VALIDATION_ERROR', 'Las referencias de imagen deben ser texto no vacío.')
    value = value.strip()
    if value.startswith('data:'):
        header, separator, encoded = value.partition(',')
        if (
            not separator
            or header not in {'data:{};base64'.format(mime) for mime in _MIME_TYPES.values()}
            or len(encoded) > ((MAX_IMAGE_BYTES + 2) // 3) * 4
        ):
            raise APIError(400, 'VALIDATION_ERROR', 'La imagen codificada no es válida.')
        try:
            data = base64.b64decode(encoded, validate=True)
        except (binascii.Error, ValueError):
            raise APIError(400, 'VALIDATION_ERROR', 'La imagen codificada no es válida.')
        canonical = image_data_uri(data)
        if not canonical.startswith(header + ','):
            raise APIError(400, 'VALIDATION_ERROR', 'El tipo de imagen no coincide con su contenido.')
        return canonical
    if len(value) > 2048:
        raise APIError(400, 'VALIDATION_ERROR', 'La referencia de imagen supera 2048 caracteres.')
    return value
