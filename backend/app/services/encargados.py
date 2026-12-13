from flask import current_app

from app.services.api_errors import APIError


ENCARGADOS = (
    {
        'tipo': 'entrenador_cooperativo',
        'nombre': 'Entrenador/a Grumpi',
        'descripcion': 'Comprueba al empezar la clase que el grupo ha completado la tarea.',
        'imagen': 'assets/encargados/Encargado1_entrenadorGrumpiCooperativo.1.png',
    },
    {
        'tipo': 'policia_cooperativo',
        'nombre': 'Policía Grumpi',
        'descripcion': 'Cuida el silencio del grupo y comunica los conflictos.',
        'imagen': 'assets/encargados/Encargado2_policíaGrumpiCooperativo.1.png',
    },
    {
        'tipo': 'enfermero_cooperativo',
        'nombre': 'Enfermera/o Grumpi',
        'descripcion': 'Reparte y recoge el material, y ayuda a que el grupo lo cuide.',
        'imagen': 'assets/encargados/Encargado3_enfermeroGrumpiCooperativo.1.png',
    },
    {
        'tipo': 'profesor_cooperativo',
        'nombre': 'Profesor Grumpi',
        'descripcion': 'Media en el grupo y transmite al docente la información de los encargados.',
        'imagen': 'assets/encargados/Encargado4_profesorGrumpiCooperativo.1.png',
    },
    {
        'tipo': 'team_star_cooperativo',
        'nombre': 'Team Star',
        'descripcion': 'Al final de cada sesión comprueba que el grupo anote la tarea en la agenda.',
        'imagen': 'assets/encargados/Encargado5_TeamStarCooperativo.1.png',
    },
    {
        'tipo': 'responsable',
        'nombre': 'Responsable Grumpi',
        'descripcion': 'Cuida el orden de la fila, la puerta, la luz y la decoración del aula.',
        'imagen': 'assets/encargados/_Encargado1_ResponsableGrumpi._1.jpg',
    },
    {
        'tipo': 'erudito',
        'nombre': 'Erudito/a Grumpi',
        'descripcion': 'Cuida y ordena la biblioteca y el mueble de material del aula.',
        'imagen': 'assets/encargados/_Encargado2_EruditoGrumpi._1.jpg',
    },
    {
        'tipo': 'jugador',
        'nombre': 'Jugadores Grumpi',
        'descripcion': 'Cuida el rincón de juegos, su orden y sus materiales.',
        'imagen': 'assets/encargados/_Encargado3_JugadorGrumpi._1.jpg',
    },
    {
        'tipo': 'cientifico',
        'nombre': 'Científicos Grumpi',
        'descripcion': 'Cuida el rincón TIC y comprueba que sus equipos y la pizarra estén apagados.',
        'imagen': 'assets/encargados/_Encargado4_CientíficoGrumpi._1.jpg',
    },
    {
        'tipo': 'limpiador',
        'nombre': 'Limpiadores Grumpi',
        'descripcion': 'Ayuda a mantener ordenados el aula y el rincón de la calma.',
        'imagen': 'assets/encargados/_Encargado5_LimpiadorGrumpi._1.jpg',
    },
)
for encargado in ENCARGADOS:
    encargado['categoria'] = 'equipo' if encargado['tipo'].endswith('_cooperativo') else 'clase'
_BY_TYPE = {encargado['tipo']: encargado for encargado in ENCARGADOS}


def validate_encargado_type(value):
    if value is not None and (not isinstance(value, str) or value not in _BY_TYPE):
        raise APIError(400, 'VALIDATION_ERROR', 'tipo no corresponde a un encargado válido.')
    return value


def get_encargado(value):
    if value is None:
        return None
    encargado = _BY_TYPE.get(value)
    if encargado is None:
        current_app.logger.error('El alumno tiene un tipo de encargado no reconocido: %s', value)
        raise APIError(500, 'INVALID_DATA', 'El tipo de encargado guardado no es válido.')
    return dict(encargado)
