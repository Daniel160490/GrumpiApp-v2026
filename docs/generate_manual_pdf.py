#!/usr/bin/env python3
"""Generate the official Los Grumpis classroom and technical manual."""

from datetime import date
from io import BytesIO
from pathlib import Path

from PIL import Image as PillowImage
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.platypus import (
    BaseDocTemplate,
    Flowable,
    Frame,
    KeepTogether,
    NextPageTemplate,
    PageBreak,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)
from reportlab.platypus.tableofcontents import TableOfContents


ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "frontend" / "src" / "assets"
OUTPUT = ROOT / "docs" / "Manual_Oficial_Los_Grumpis.pdf"
PAGE_WIDTH, PAGE_HEIGHT = A4
PAGE_LEFT = 17 * mm
PAGE_RIGHT = 17 * mm
PAGE_TOP = 23 * mm
PAGE_BOTTOM = 17 * mm
CONTENT_WIDTH = PAGE_WIDTH - PAGE_LEFT - PAGE_RIGHT

NAVY = colors.HexColor("#1E293B")
BLUE = colors.HexColor("#3B82F6")
PALE_BLUE = colors.HexColor("#EFF6FF")
PALE = colors.HexColor("#F7F9FC")
MUTED = colors.HexColor("#64748B")
GOLD = colors.HexColor("#F59E0B")
PALE_GOLD = colors.HexColor("#FFFBEB")
GREEN = colors.HexColor("#15803D")
PALE_GREEN = colors.HexColor("#F0FDF4")
PINK = colors.HexColor("#DB2777")
PALE_PINK = colors.HexColor("#FDF2F8")
WHITE = colors.white

IMAGES_USED = set()


def verify_asset(relative_path):
    """Validate an on-disk image before allowing it into the PDF."""
    path = ASSETS / relative_path
    if not path.is_file():
        raise FileNotFoundError("Required project image is missing: {}".format(path))
    try:
        with PillowImage.open(path) as image:
            image.verify()
        with PillowImage.open(path) as image:
            if image.width < 1 or image.height < 1:
                raise ValueError("Image has invalid dimensions.")
    except Exception as error:
        raise ValueError("Invalid project image: {}".format(path)) from error
    IMAGES_USED.add(path.resolve())
    return path


class AspectImage(Flowable):
    """An image flowable scaled proportionally inside a fixed bounding box."""

    def __init__(self, relative_path, max_width, max_height):
        super().__init__()
        self.path = verify_asset(relative_path)
        with PillowImage.open(self.path) as image:
            source_width, source_height = image.size
        scale = min(max_width / source_width, max_height / source_height)
        self.width = source_width * scale
        self.height = source_height * scale
        self.max_width = max_width
        self.max_height = max_height
        self.hAlign = "CENTER"
        target_size = (
            max(1, round(self.width * 220 / 72)),
            max(1, round(self.height * 220 / 72)),
        )
        with PillowImage.open(self.path) as source:
            has_alpha = source.mode in ("RGBA", "LA") or "transparency" in source.info
            image = source.convert("RGBA" if has_alpha else "RGB")
            image.thumbnail(target_size, PillowImage.Resampling.LANCZOS)
            image_data = BytesIO()
            if has_alpha:
                image.save(image_data, format="PNG", optimize=True)
            else:
                image.save(image_data, format="JPEG", quality=88, optimize=True)
            image_data.seek(0)
            self.image_reader = ImageReader(image_data)

    def draw(self):
        self.canv.drawImage(
            self.image_reader,
            0,
            0,
            width=self.width,
            height=self.height,
            preserveAspectRatio=True,
            anchor="c",
            mask="auto",
        )


def image(relative_path, width=38 * mm, height=28 * mm):
    return AspectImage(relative_path, width, height)


def make_styles():
    styles = getSampleStyleSheet()
    styles.add(ParagraphStyle(
        name="CoverTitle",
        parent=styles["Title"],
        fontName="Helvetica-Bold",
        fontSize=25,
        leading=30,
        textColor=NAVY,
        alignment=TA_CENTER,
        spaceAfter=8,
    ))
    styles.add(ParagraphStyle(
        name="CoverSubtitle",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=12,
        leading=18,
        textColor=MUTED,
        alignment=TA_CENTER,
    ))
    styles.add(ParagraphStyle(
        name="ChapterTitle",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=19,
        leading=23,
        textColor=NAVY,
        spaceBefore=4,
        spaceAfter=12,
        keepWithNext=True,
    ))
    styles.add(ParagraphStyle(
        name="SectionTitle",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=13,
        leading=16,
        textColor=BLUE,
        spaceBefore=12,
        spaceAfter=6,
        keepWithNext=True,
    ))
    styles.add(ParagraphStyle(
        name="SubsectionTitle",
        parent=styles["Heading3"],
        fontName="Helvetica-Bold",
        fontSize=10.5,
        leading=13,
        textColor=NAVY,
        spaceBefore=8,
        spaceAfter=4,
        keepWithNext=True,
    ))
    styles.add(ParagraphStyle(
        name="BodyCopy",
        parent=styles["BodyText"],
        fontName="Helvetica",
        fontSize=9.2,
        leading=13.2,
        textColor=NAVY,
        spaceAfter=6,
    ))
    styles.add(ParagraphStyle(
        name="BodySmall",
        parent=styles["BodyCopy"],
        fontSize=8,
        leading=10.5,
        spaceAfter=3,
    ))
    styles.add(ParagraphStyle(
        name="TableCopy",
        parent=styles["BodyCopy"],
        fontSize=7.6,
        leading=9.5,
        spaceAfter=0,
    ))
    styles.add(ParagraphStyle(
        name="TableHeader",
        parent=styles["TableCopy"],
        fontName="Helvetica-Bold",
        textColor=WHITE,
    ))
    styles.add(ParagraphStyle(
        name="MutedCopy",
        parent=styles["BodyCopy"],
        fontSize=8.2,
        textColor=MUTED,
    ))
    styles.add(ParagraphStyle(
        name="CalloutCopy",
        parent=styles["BodyCopy"],
        fontSize=8.8,
        leading=12,
        spaceAfter=0,
    ))
    styles.add(ParagraphStyle(
        name="TOCTitle",
        parent=styles["ChapterTitle"],
        spaceAfter=10,
    ))
    styles.add(ParagraphStyle(
        name="TOCLevel0",
        fontName="Helvetica-Bold",
        fontSize=9.5,
        leading=14,
        leftIndent=0,
        firstLineIndent=0,
        textColor=NAVY,
        spaceBefore=3,
    ))
    styles.add(ParagraphStyle(
        name="TOCLevel1",
        fontName="Helvetica",
        fontSize=8.5,
        leading=12,
        leftIndent=14,
        firstLineIndent=0,
        textColor=MUTED,
    ))
    return styles


STYLES = make_styles()


def paragraph(text, style="BodyCopy"):
    return Paragraph(text, STYLES[style])


def chapter(text):
    return Paragraph(text, STYLES["ChapterTitle"])


def section(text):
    return Paragraph(text, STYLES["SectionTitle"])


def subsection(text):
    return Paragraph(text, STYLES["SubsectionTitle"])


def bullet(text):
    return Paragraph("&#8226;&nbsp;&nbsp;" + text, STYLES["BodyCopy"])


def callout(text, kind="info", width=CONTENT_WIDTH):
    palette = {
        "info": (PALE_BLUE, BLUE),
        "tip": (PALE_GREEN, GREEN),
        "warning": (PALE_GOLD, GOLD),
        "alert": (PALE_PINK, PINK),
    }
    background, accent = palette[kind]
    table = Table([[paragraph(text, "CalloutCopy")]], colWidths=[width])
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), background),
        ("BOX", (0, 0), (-1, -1), 0.6, accent),
        ("LINEBEFORE", (0, 0), (0, -1), 4, accent),
        ("LEFTPADDING", (0, 0), (-1, -1), 12),
        ("RIGHTPADDING", (0, 0), (-1, -1), 10),
        ("TOPPADDING", (0, 0), (-1, -1), 9),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 9),
    ]))
    return KeepTogether([table, Spacer(1, 7)])


def data_table(rows, widths, repeat_rows=1, font_size=7.6):
    table = Table(
        rows,
        colWidths=widths,
        repeatRows=repeat_rows,
        hAlign="LEFT",
        splitByRow=1,
    )
    commands = [
        ("BACKGROUND", (0, 0), (-1, 0), NAVY),
        ("TEXTCOLOR", (0, 0), (-1, 0), WHITE),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("GRID", (0, 0), (-1, -1), 0.35, colors.HexColor("#CBD5E1")),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]
    for row_index in range(1, len(rows)):
        if row_index % 2 == 0:
            commands.append(("BACKGROUND", (0, row_index), (-1, row_index), PALE))
    table.setStyle(TableStyle(commands))
    return table


def cell(text, style="TableCopy"):
    return paragraph(text, style)


class FlowDiagram(Flowable):
    def __init__(self, labels, width=CONTENT_WIDTH, height=58):
        super().__init__()
        self.labels = labels
        self.width = width
        self.height = height

    @staticmethod
    def wrap_lines(text, font_name, font_size, max_width):
        words = text.split()
        lines = []
        current = ""
        for word in words:
            candidate = (current + " " + word).strip()
            if current and stringWidth(candidate, font_name, font_size) > max_width:
                lines.append(current)
                current = word
            else:
                current = candidate
        if current:
            lines.append(current)
        return lines

    def draw(self):
        count = len(self.labels)
        gap = 18
        box_width = (self.width - gap * (count - 1)) / count
        box_height = 42
        y = 8
        for index, label in enumerate(self.labels):
            x = index * (box_width + gap)
            self.canv.setFillColor(PALE_BLUE if index % 2 == 0 else PALE)
            self.canv.setStrokeColor(BLUE)
            self.canv.roundRect(x, y, box_width, box_height, 8, fill=1, stroke=1)
            lines = self.wrap_lines(label, "Helvetica-Bold", 8, box_width - 12)
            self.canv.setFillColor(NAVY)
            self.canv.setFont("Helvetica-Bold", 8)
            line_height = 10
            block_height = len(lines) * line_height
            text_y = y + (box_height + block_height) / 2 - line_height + 1
            for line in lines:
                self.canv.drawCentredString(x + box_width / 2, text_y, line)
                text_y -= line_height
            if index < count - 1:
                arrow_x1 = x + box_width + 3
                arrow_x2 = x + box_width + gap - 3
                arrow_y = y + box_height / 2
                self.canv.setStrokeColor(GOLD)
                self.canv.setFillColor(GOLD)
                self.canv.line(arrow_x1, arrow_y, arrow_x2, arrow_y)
                self.canv.line(arrow_x2 - 4, arrow_y + 3, arrow_x2, arrow_y)
                self.canv.line(arrow_x2 - 4, arrow_y - 3, arrow_x2, arrow_y)


class ManualDocTemplate(BaseDocTemplate):
    def __init__(self, filename):
        super().__init__(
            str(filename),
            pagesize=A4,
            leftMargin=PAGE_LEFT,
            rightMargin=PAGE_RIGHT,
            topMargin=PAGE_TOP,
            bottomMargin=PAGE_BOTTOM,
            title="Los Grumpis - Manual Oficial de Aula y Guia Tecnica",
            author="Los Grumpis",
            subject="Guia de aula y referencia tecnica del proyecto Los Grumpis",
        )
        self._heading_index = 0
        cover_frame = Frame(
            22 * mm,
            20 * mm,
            PAGE_WIDTH - 44 * mm,
            PAGE_HEIGHT - 40 * mm,
            id="cover",
            leftPadding=0,
            rightPadding=0,
            topPadding=0,
            bottomPadding=0,
        )
        body_frame = Frame(
            PAGE_LEFT,
            PAGE_BOTTOM,
            CONTENT_WIDTH,
            PAGE_HEIGHT - PAGE_TOP - PAGE_BOTTOM,
            id="body",
            leftPadding=0,
            rightPadding=0,
            topPadding=0,
            bottomPadding=0,
        )
        self.addPageTemplates([
            PageTemplate(id="cover", frames=[cover_frame], onPage=draw_cover),
            PageTemplate(id="body", frames=[body_frame], onPage=draw_body),
        ])

    def beforeDocument(self):
        self._heading_index = 0
        super().beforeDocument()

    def afterFlowable(self, flowable):
        if not isinstance(flowable, Paragraph):
            return
        style_name = flowable.style.name
        if style_name not in ("ChapterTitle", "SectionTitle"):
            return
        level = 0 if style_name == "ChapterTitle" else 1
        text = flowable.getPlainText()
        self._heading_index += 1
        key = "manual-section-{}".format(self._heading_index)
        self.canv.bookmarkPage(key)
        self.canv.addOutlineEntry(text, key, level=level, closed=False)
        self.notify("TOCEntry", (level, text, self.page, key))


def draw_cover(canvas, document):
    canvas.saveState()
    canvas.setFillColor(PALE)
    canvas.rect(0, 0, PAGE_WIDTH, PAGE_HEIGHT, stroke=0, fill=1)
    canvas.setFillColor(PALE_BLUE)
    canvas.circle(PAGE_WIDTH - 7 * mm, PAGE_HEIGHT - 9 * mm, 43 * mm, stroke=0, fill=1)
    canvas.setFillColor(PALE_GOLD)
    canvas.circle(5 * mm, 4 * mm, 35 * mm, stroke=0, fill=1)
    canvas.setStrokeColor(colors.HexColor("#DBEAFE"))
    canvas.setLineWidth(1)
    canvas.roundRect(10 * mm, 10 * mm, PAGE_WIDTH - 20 * mm, PAGE_HEIGHT - 20 * mm, 9 * mm, stroke=1, fill=0)
    canvas.restoreState()


def draw_body(canvas, document):
    canvas.saveState()
    canvas.setFillColor(BLUE)
    canvas.rect(0, PAGE_HEIGHT - 9 * mm, PAGE_WIDTH, 9 * mm, stroke=0, fill=1)
    canvas.setFillColor(NAVY)
    canvas.setFont("Helvetica-Bold", 8)
    canvas.drawString(PAGE_LEFT, PAGE_HEIGHT - 16 * mm, "LOS GRUMPIS")
    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(MUTED)
    canvas.drawRightString(
        PAGE_WIDTH - PAGE_RIGHT,
        PAGE_HEIGHT - 16 * mm,
        "Manual Oficial de Aula y Guia Tecnica",
    )
    canvas.setStrokeColor(colors.HexColor("#CBD5E1"))
    canvas.setLineWidth(0.5)
    canvas.line(PAGE_LEFT, 12 * mm, PAGE_WIDTH - PAGE_RIGHT, 12 * mm)
    canvas.setFont("Helvetica", 7.5)
    canvas.setFillColor(MUTED)
    canvas.drawString(PAGE_LEFT, 7 * mm, "Edicion 1.0 | {}".format(date.today().strftime("%d-%m-%Y")))
    canvas.drawRightString(PAGE_WIDTH - PAGE_RIGHT, 7 * mm, "Pagina {}".format(document.page))
    canvas.restoreState()


def make_toc():
    toc = TableOfContents()
    toc.levelStyles = [STYLES["TOCLevel0"], STYLES["TOCLevel1"]]
    toc.dotsMinLevel = 0
    toc.rightColumnWidth = 18 * mm
    return toc


def image_tile(asset_path, label, width, max_height=25 * mm, background=PALE):
    tile = Table(
        [[image(asset_path, width - 8 * mm, max_height)], [paragraph(label, "TableCopy")]],
        colWidths=[width],
        hAlign="CENTER",
    )
    tile.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), background),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("LEFTPADDING", (0, 0), (-1, -1), 3),
        ("RIGHTPADDING", (0, 0), (-1, -1), 3),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    return tile


def make_medal_cell(name, filename, folder="medals"):
    content = [
        image("{}/{}".format(folder, filename), 24 * mm, 23 * mm),
        paragraph(name, "TableCopy"),
    ]
    inner = Table([[content[0]], [content[1]]], colWidths=[47 * mm], hAlign="CENTER")
    inner.setStyle(TableStyle([
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 3),
        ("RIGHTPADDING", (0, 0), (-1, -1), 3),
        ("TOPPADDING", (0, 0), (-1, -1), 3),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
    ]))
    return inner


def build_story():
    story = []
    month_names = (
        "enero", "febrero", "marzo", "abril", "mayo", "junio",
        "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
    )
    today = date.today()
    spanish_date = "{} de {} de {}".format(
        today.day,
        month_names[today.month - 1],
        today.year,
    )
    logo = image("logo/logoApp.png", 45 * mm, 45 * mm)
    general_card = image("grumpis/general/001.1.png", 43 * mm, 38 * mm)
    howto_card = image("grumpis/howToGetGrumpis/_001._1.jpg", 43 * mm, 38 * mm)

    story.extend([
        Spacer(1, 10 * mm),
        logo,
        Spacer(1, 7 * mm),
        paragraph("LOS GRUMPIS", "CoverSubtitle"),
        Spacer(1, 3 * mm),
        paragraph("Manual Oficial de Aula<br/>y Guia Tecnica", "CoverTitle"),
        paragraph(
            "Una guia practica para el profesorado, el alumnado y el equipo que "
            "mantiene la plataforma.",
            "CoverSubtitle",
        ),
        Spacer(1, 9 * mm),
        Table(
            [[general_card, howto_card]],
            colWidths=[61 * mm, 61 * mm],
            hAlign="CENTER",
            style=TableStyle([
                ("BACKGROUND", (0, 0), (-1, -1), WHITE),
                ("BOX", (0, 0), (-1, -1), 0.8, colors.HexColor("#DBEAFE")),
                ("INNERGRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#DBEAFE")),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, -1), 8),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
            ]),
        ),
        Spacer(1, 4 * mm),
        paragraph(
            "Carta de coleccion / perfil (izquierda) y carta de obtencion en "
            "Grumpidex (derecha).",
            "MutedCopy",
        ),
        Spacer(1, 8 * mm),
        callout(
            "<b>Edicion 1.0</b><br/>Generado el {}<br/>"
            "Material de referencia del proyecto Los Grumpis".format(spanish_date),
            "info",
            width=PAGE_WIDTH - 44 * mm,
        ),
        NextPageTemplate("body"),
        PageBreak(),
    ])

    toc = make_toc()
    story.extend([
        paragraph("Indice de contenidos", "TOCTitle"),
        paragraph(
            "Selecciona un bloque para consultar la dinamica de aula, los pasos "
            "de administracion, el portal del alumnado o la referencia tecnica.",
            "MutedCopy",
        ),
        Spacer(1, 4 * mm),
        toc,
        PageBreak(),
    ])

    story.extend([
        chapter("1. Vision general y dinamica pedagogica"),
        paragraph(
            "<b>Los Grumpis</b> es una experiencia de gamificacion de aula para "
            "los cursos de 1.o a 6.o de Primaria. El esfuerzo, la participacion "
            "y los retos de aprendizaje se representan mediante Grumpis, "
            "energias, medallas, encargos y Grumpidolares.",
        ),
        paragraph(
            "El profesorado administra los registros y las recompensas. El "
            "alumnado accede con un PIN y consulta su perfil, su coleccion y la "
            "Grumpidex. Las cantidades reales del alumno proceden del backend; "
            "el manual distingue esas funciones de las pantallas que aun son "
            "prototipos locales.",
        ),
        subsection("Ciclos y energias"),
        paragraph(
            "Los cursos se guardan como enteros del 1 al 6. Para las reglas "
            "pedagogicas se agrupan en tres ciclos: cursos 1-2, 3-4 y 5-6. "
            "Las nueve energias del dominio son Agua, Fuego, Tierra, Aire, "
            "Rayo, Luz, Oscuridad, Vida y Normal.",
        ),
        subsection("Flujo general del aula"),
        FlowDiagram([
            "Retos, trabajo y convivencia",
            "Reconocimiento del profesorado",
            "Recompensas y progreso del alumno",
        ]),
        Spacer(1, 3 * mm),
        callout(
            "La aplicacion registra y muestra el progreso. La decision sobre "
            "que reto se completa, que recompensa se concede y cuando cambia "
            "el rol de encargado sigue correspondiendo al profesorado.",
            "tip",
        ),
    ])

    story.extend([
        chapter("2. Guia del profesorado"),
        section("2.1 Primera configuracion del centro"),
        paragraph(
            "Al abrir Acceso, la pantalla consulta <b>GET /api/auth/setup-status</b>. "
            "Si no hay cuentas de profesor/admin, ofrece Primera configuracion. "
            "El alta valida nombre, correo, rol y una contrasena de 6 a 1024 "
            "caracteres. El codigo de configuracion se envia en el encabezado "
            "<b>X-Admin-Setup-Token</b>; nunca se obtiene del estado publico.",
        ),
        FlowDiagram([
            "Responsable facilita el codigo",
            "Se crea la primera cuenta docente",
            "La respuesta inicia sesion administrativa",
        ]),
        Spacer(1, 3 * mm),
        callout(
            "El valor de desarrollo configurado actualmente es "
            "<b>GRUMPIS-AULA-2026</b>. Sustituyalo por un valor privado en "
            "produccion y entreguelo solo al responsable autorizado.",
            "warning",
        ),
        paragraph(
            "Tambien se puede crear la primera cuenta con el comando interactivo "
            "<b>python -m flask --app run.py create-first-admin</b> (desde "
            "backend/), o configurar BOOTSTRAP_ADMIN_EMAIL y "
            "BOOTSTRAP_ADMIN_PASSWORD. El proceso solo crea una cuenta si no "
            "existe ya otra de profesorado/admin.",
        ),
        section("2.2 Gestion del alumnado"),
        paragraph(
            "En <b>/admin/students</b>, el profesorado puede filtrar por curso, "
            "dar de alta, editar y eliminar alumnos; configurar o reemplazar "
            "su PIN; ajustar sus energias y moneda; actualizar medallas y "
            "marcar el rol de encargado.",
        ),
        data_table([
            [cell("Dato", "TableHeader"), cell("Regla al crear", "TableHeader")],
            [cell("Nombre y curso"), cell("Nombre de 1-100 caracteres; curso entero 1-6.")],
            [cell("Grumpidolares"), cell("Empieza en 0. Los ajustes por delta no permiten saldo negativo.")],
            [cell("Energias"), cell("Los nueve tipos se inicializan en 0; el profesorado puede sumar o restar cantidades.")],
            [cell("Medallas y objetos"), cell("Lista de medallas vacia e inventario vacio.")],
            [cell("Grumpis y encargado"), cell("Coleccion sin instancias; rol_encargado empieza en false.")],
            [cell("PIN"), cell("Cuatro digitos como texto; el backend conserva solo un hash.")],
        ], [46 * mm, CONTENT_WIDTH - 46 * mm]),
        Spacer(1, 4 * mm),
        callout(
            "El alta inicial no admite recompensas prefijadas. Los nuevos "
            "alumnos no reciben valores ficticios ni datos de demostracion.",
            "tip",
        ),
        section("2.3 Moneda, energias, medallas y roles"),
        paragraph(
            "Para sumar/restar moneda o energias se usan ajustes por delta. "
            "Un resultado negativo se rechaza con error de validacion. Las "
            "medallas son identificadores unicos del 1 al 9. El rol "
            "<b>encargado</b> se establece mediante rol_encargado; coordine "
            "su vigencia semanal fuera de cualquier automatismo que no este "
            "implementado.",
        ),
        section("2.4 Asignar, evolucionar y retirar Grumpis"),
        paragraph(
            "Abra Gestion de Grumpis en la ficha del alumno. Seleccione una "
            "especie existente para asignarla, elija una especie destino para "
            "evolucionar una instancia o retire esa instancia. La pertenencia "
            "se guarda en la relacion <b>student_grumpis</b> con ID propio; "
            "<b>trainer_id</b> del catalogo no identifica al propietario.",
        ),
        callout(
            "El catalogo no define una cadena de evolucion formal. La interfaz "
            "deja que el docente seleccione una especie destino existente; la "
            "operacion actual no descuenta energias ni Grumpidolares.",
            "warning",
        ),
        paragraph(
            "Los objetos se actualizan enviando la lista u objeto JSON completo "
            "a PATCH /api/admin/students/{id}. Enviar una lista vacia elimina "
            "el inventario registrado.",
        ),
        section("2.5 Semillas de prueba"),
        paragraph(
            "backend/seed.py es una tarea manual e idempotente para desarrollo. "
            "Crea registros de prueba de administracion, alumnos y Grumpis si "
            "faltan. <b>No la ejecute en una base de produccion</b>: no forma "
            "parte de create_app() ni del arranque normal.",
        ),
    ])

    story.extend([
        chapter("3. Guia del alumnado"),
        section("3.1 Acceso con PIN"),
        paragraph(
            "El alumno elige su curso, selecciona su nombre en el directorio y "
            "escribe el PIN de cuatro digitos. El servidor verifica el PIN "
            "hasheado y entrega una sesion de una hora limitada a ese alumno.",
        ),
        FlowDiagram([
            "Elegir curso y alumno",
            "Introducir PIN de 4 digitos",
            "Abrir el menu de clase",
        ]),
        Spacer(1, 4 * mm),
        section("3.2 Perfil, mochila y coleccion"),
        paragraph(
            "El perfil consulta los datos reales del alumno: Grumpidolares, "
            "cantidades por energia, medallas, rol de encargado e inventario. "
            "La mochila muestra los objetos conocidos y los Grumpis que el "
            "backend tiene asignados. Si una imagen de objeto no se reconoce, "
            "se conserva el dato y se omite la miniatura.",
        ),
        section("3.3 Grumpidex"),
        paragraph(
            "La Grumpidex carga el catalogo desde GET /api/grumpis/. Las cartas "
            "locales de <b>howToGetGrumpis/</b> ilustran como conseguir cada "
            "criatura; la carpeta <b>general/</b> se reserva para las "
            "criaturas ya asignadas y la coleccion del alumno.",
        ),
        KeepTogether([
            Table(
                [[
                    [image("grumpis/general/001.1.png", 52 * mm, 58 * mm),
                     paragraph("GENERAL<br/><font color='#64748B'>Coleccion y perfil</font>", "TableCopy")],
                    [image("grumpis/howToGetGrumpis/_001._1.jpg", 52 * mm, 58 * mm),
                     paragraph("HOW TO GET<br/><font color='#64748B'>Grumpidex y obtencion</font>", "TableCopy")],
                ]],
                colWidths=[CONTENT_WIDTH / 2, CONTENT_WIDTH / 2],
                style=TableStyle([
                    ("BACKGROUND", (0, 0), (-1, -1), PALE),
                    ("BOX", (0, 0), (-1, -1), 0.6, colors.HexColor("#CBD5E1")),
                    ("INNERGRID", (0, 0), (-1, -1), 0.5, WHITE),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                    ("LEFTPADDING", (0, 0), (-1, -1), 8),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                    ("TOPPADDING", (0, 0), (-1, -1), 8),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
                ]),
            ),
        ]),
        Spacer(1, 4 * mm),
        section("3.4 Tienda, blog y juego: estado actual"),
        callout(
            "<b>En desarrollo:</b> la tienda presenta un catalogo local de "
            "objetos y un saldo inicial de demostracion en el frontend. Las "
            "compras no se persisten ni descuentan el saldo real del alumno "
            "en el backend. No utilice ese saldo como registro oficial.",
            "alert",
        ),
        paragraph(
            "El blog y su editor muestran contenido o confirmaciones locales; "
            "no hay blueprint /api/blog registrado en la aplicacion Flask. "
            "Tampoco existe una ruta Angular /game, aunque hay recursos graficos "
            "de juego en assets/game/. Trate estas funciones como "
            "<b>proximamente</b>.",
        ),
    ])

    story.extend([
        chapter("4. Catalogo visual de recursos"),
        section("4.1 Grumpidolares"),
        KeepTogether([
            Table(
                [[
                    image("grumpidolar/MONEDA_GRUMPI_CARA.png", 34 * mm, 27 * mm),
                    image("grumpidolar/MONEDA_GRUMPI_CRUZ.png", 34 * mm, 27 * mm),
                ], [
                    paragraph("Cara", "TableCopy"),
                    paragraph("Cruz", "TableCopy"),
                ]],
                colWidths=[CONTENT_WIDTH / 2, CONTENT_WIDTH / 2],
                style=TableStyle([
                    ("BACKGROUND", (0, 0), (-1, -1), PALE_GOLD),
                    ("BOX", (0, 0), (-1, -1), 0.5, GOLD),
                    ("INNERGRID", (0, 0), (-1, -1), 0.5, WHITE),
                    ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("TOPPADDING", (0, 0), (-1, -1), 6),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ]),
            ),
        ]),
        section("4.2 Energias e sus iconos"),
    ])

    energy_types = [
        ("Agua", "AGUA"),
        ("Fuego", "FUEGO"),
        ("Tierra", "TIERRA"),
        ("Aire", "AIRE"),
        ("Rayo", "RAYO"),
        ("Luz", "LUZ"),
        ("Oscuridad", "OSCURIDAD"),
        ("Vida", "VIDA"),
        ("Normal", "NORMAL"),
    ]
    energy_rows = [[
        cell("Icono de perfil", "TableHeader"),
        cell("Ilustracion", "TableHeader"),
        cell("Tipo", "TableHeader"),
    ]]
    for name, file_name in energy_types:
        energy_rows.append([
            image("iconEnergies/{}2.0.PNG".format(name), 18 * mm, 15 * mm),
            image("energies/ENERGIA_{}.1.png".format(file_name), 18 * mm, 15 * mm),
            cell(name),
        ])
    story.append(data_table(energy_rows, [26 * mm, 26 * mm, CONTENT_WIDTH - 52 * mm]))

    story.extend([
        section("4.3 Medallas"),
    ])
    medal_data = [
        ("Agua", "Medalla1_Agua.jpg"),
        ("Tierra", "Medalla2_Tierra.jpg"),
        ("Vida", "Medalla3_Vida.jpg"),
        ("Fuego", "Medalla4_Fuego.jpg"),
        ("Aire", "Medalla5_Aire.jpg"),
        ("Rayo", "Medalla6_Rayo.jpg"),
        ("Normal", "Medalla7_Normal.jpg"),
        ("Oscuridad", "Medalla8_Oscuridad.jpg"),
        ("Luz", "Medalla9_Luz.png"),
    ]
    medal_cells = [make_medal_cell(name, filename) for name, filename in medal_data]
    medal_grid = Table(
        [medal_cells[index:index + 3] for index in range(0, len(medal_cells), 3)],
        colWidths=[CONTENT_WIDTH / 3] * 3,
        hAlign="LEFT",
        splitByRow=1,
    )
    medal_grid.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), PALE),
        ("BOX", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
        ("INNERGRID", (0, 0), (-1, -1), 0.5, WHITE),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("LEFTPADDING", (0, 0), (-1, -1), 3),
        ("RIGHTPADDING", (0, 0), (-1, -1), 3),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    story.append(medal_grid)

    story.extend([
        section("4.4 Objetos de combate"),
        paragraph(
            "Estas miniaturas proceden de assets/objects/. Los nombres y "
            "precios que aparecen en la interfaz de la tienda son un catalogo "
            "local de presentacion, no una confirmacion de compra persistida.",
            "MutedCopy",
        ),
    ])
    objects = [
        ("Pocion", "Pocion.1.png", "Recuperacion"),
        ("Antidoto", "Antidoto.1.png", "Estados alterados"),
        ("Despertador", "Despertador.1.png", "Combate"),
        ("Gafas de sol", "Gafas_de_sol.1.png", "Proteccion"),
        ("Desfibrilador", "Desfibrilador.1.png", "Reanimacion"),
        ("Extintor", "Extintor.1.png", "Combate"),
    ]
    object_rows = [[cell("Imagen", "TableHeader"), cell("Objeto", "TableHeader"), cell("Uso descrito en la tienda", "TableHeader")]]
    for name, filename, use in objects:
        object_rows.append([
            image("objects/{}".format(filename), 20 * mm, 18 * mm),
            cell(name),
            cell(use),
        ])
    story.append(data_table(object_rows, [27 * mm, 45 * mm, CONTENT_WIDTH - 72 * mm]))

    story.extend([
        section("4.5 Encargados y recursos del aula"),
    ])
    roles = [
        ("Entrenador", "Encargado1_entrenadorGrumpiCooperativo.1.png"),
        ("Policia", "Encargado2_policíaGrumpiCooperativo.1.png"),
        ("Enfermero", "Encargado3_enfermeroGrumpiCooperativo.1.png"),
        ("Profesor", "Encargado4_profesorGrumpiCooperativo.1.png"),
        ("Team Star", "Encargado5_TeamStarCooperativo.1.png"),
        ("Responsable", "_Encargado1_ResponsableGrumpi._1.jpg"),
        ("Erudito", "_Encargado2_EruditoGrumpi._1.jpg"),
        ("Jugador", "_Encargado3_JugadorGrumpi._1.jpg"),
        ("Cientifico", "_Encargado4_CientíficoGrumpi._1.jpg"),
        ("Limpiador", "_Encargado5_LimpiadorGrumpi._1.jpg"),
    ]
    role_cells = [
        image_tile(
            "encargados/{}".format(filename),
            name,
            CONTENT_WIDTH / 2 - 2 * mm,
            23 * mm,
            PALE_BLUE,
        )
        for name, filename in roles
    ]
    role_grid = Table(
        [role_cells[index:index + 2] for index in range(0, len(role_cells), 2)],
        colWidths=[CONTENT_WIDTH / 2] * 2,
        hAlign="LEFT",
    )
    role_grid.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), PALE_BLUE),
        ("BOX", (0, 0), (-1, -1), 0.5, colors.HexColor("#BFDBFE")),
        ("INNERGRID", (0, 0), (-1, -1), 1, WHITE),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
    ]))
    story.append(role_grid)

    story.extend([
        section("4.6 Gimnasios, lideres y mapas"),
    ])
    maps = [
        ("Bosque y desierto", "mapas/bosque_desierto.png"),
        ("Volcan y oceano", "mapas/volcan_oceano.png"),
        ("Gelido y cielo", "mapas/gelido_cielo.png"),
    ]
    map_cells = [
        [image(path, 48 * mm, 39 * mm), paragraph(name, "TableCopy")]
        for name, path in maps
    ]
    map_grid = Table(
        [[Table([[img], [label]], colWidths=[CONTENT_WIDTH / 3 - 5 * mm]) for img, label in map_cells]],
        colWidths=[CONTENT_WIDTH / 3] * 3,
        hAlign="LEFT",
    )
    map_grid.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), PALE_GREEN),
        ("BOX", (0, 0), (-1, -1), 0.5, colors.HexColor("#BBF7D0")),
        ("INNERGRID", (0, 0), (-1, -1), 1, WHITE),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 4),
        ("RIGHTPADDING", (0, 0), (-1, -1), 4),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
    ]))
    story.extend([map_grid, Spacer(1, 3 * mm)])

    leaders = [
        ("Marco", "Marco.png"),
        ("Lucy", "Lucy.png"),
        ("Limbo", "Limbo.png"),
        ("Layla", "Layla.png"),
    ]
    leader_cells = [
        image_tile(
            "liderGym/{}".format(filename),
            name,
            CONTENT_WIDTH / 2 - 2 * mm,
            23 * mm,
            PALE,
        )
        for name, filename in leaders
    ]
    leader_grid = Table(
        [leader_cells[:2], leader_cells[2:]],
        colWidths=[CONTENT_WIDTH / 2] * 2,
        hAlign="LEFT",
    )
    leader_grid.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), PALE),
        ("BOX", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
        ("INNERGRID", (0, 0), (-1, -1), 1, WHITE),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
    ]))
    story.append(leader_grid)
    story.append(Spacer(1, 3 * mm))

    gym_badges = [
        "Medalla1_Agua.jpg",
        "Medalla2_Tierra.jpg",
        "Medalla3_Vida.jpg",
        "Medalla4_Fuego.jpg",
        "Medalla5_Aire.jpg",
        "Medalla6_Rayo.jpg",
        "Medalla7_Normal.jpg",
        "Medalla8_Oscuridad.jpg",
        "Medalla9_Luz.png",
    ]
    gym_images = [image("gimnasios/{}".format(name), 18 * mm, 18 * mm) for name in gym_badges]
    gym_grid = Table(
        [gym_images[index:index + 5] for index in range(0, len(gym_images), 5)],
        colWidths=[CONTENT_WIDTH / 5] * 5,
        hAlign="LEFT",
    )
    gym_grid.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), PALE_GOLD),
        ("BOX", (0, 0), (-1, -1), 0.5, colors.HexColor("#FDE68A")),
        ("INNERGRID", (0, 0), (-1, -1), 1, WHITE),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]))
    story.extend([
        subsection("Insignias de gimnasio"),
        gym_grid,
        Spacer(1, 5 * mm),
        subsection("Otros recursos visuales"),
    ])
    avatars = [
        ("Predefinido", "predefinido.png"),
        ("Chibi Dani", "chibi_dani.png"),
        ("Chibi Pablo", "chibi_pablo.png"),
        ("Avatar triste", "avatar-triste.png"),
    ]
    avatar_cells = [
        image_tile(
            "avatars/{}".format(filename),
            label,
            CONTENT_WIDTH / 2 - 2 * mm,
            22 * mm,
            PALE_PINK,
        )
        for label, filename in avatars
    ]
    avatar_grid = Table(
        [avatar_cells[:2], avatar_cells[2:]],
        colWidths=[CONTENT_WIDTH / 2] * 2,
        hAlign="LEFT",
    )
    avatar_grid.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), PALE_PINK),
        ("BOX", (0, 0), (-1, -1), 0.5, colors.HexColor("#FBCFE8")),
        ("INNERGRID", (0, 0), (-1, -1), 1, WHITE),
        ("ALIGN", (0, 0), (-1, -1), "CENTER"),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 6),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
    ]))
    story.extend([
        avatar_grid,
        Spacer(1, 4 * mm),
        KeepTogether([
            image("backgrounds/kids.png", 75 * mm, 45 * mm),
            paragraph("Ilustracion de aula utilizada en los recursos visuales.", "MutedCopy"),
        ]),
        PageBreak(),
    ])

    story.extend([
        chapter("5. Arquitectura tecnica y despliegue en aula"),
        section("5.1 Componentes del repositorio"),
        data_table([
            [cell("Capa", "TableHeader"), cell("Implementacion observada", "TableHeader")],
            [cell("Backend"), cell("Flask, Flask-SQLAlchemy/SQLAlchemy, SQLite por defecto y soporte de DATABASE_URL.")],
            [cell("Frontend"), cell("Angular standalone, rutas lazy, Signals para estado y ngx-translate.")],
            [cell("Datos"), cell("Catalogo Grumpi, alumnos, usuarios docentes, credenciales PIN y relacion student_grumpis.")],
            [cell("Arranque"), cell("create_app() crea tablas y el bloqueo de alta inicial; no crea alumnos demo.")],
            [cell("Servicios ausentes"), cell("No hay blueprints /api/shop ni /api/blog registrados actualmente.")],
        ], [34 * mm, CONTENT_WIDTH - 34 * mm]),
        section("5.2 Endpoints principales"),
        paragraph(
            "Los endpoints administrativos requieren Authorization: Bearer "
            "&lt;token&gt; y rol profesor/admin. Los tokens firmados vencen a los "
            "3600 segundos. Los PIN y las contrasenas se almacenan con hash.",
        ),
        data_table([
            [cell("Metodo y ruta", "TableHeader"), cell("Proposito y acceso", "TableHeader")],
            [cell("GET /api/auth/setup-status"), cell("Estado de primera configuracion; publico.")],
            [cell("POST /api/auth/setup-admin"), cell("Crea la primera cuenta; requiere X-Admin-Setup-Token; 201 o 409.")],
            [cell("POST /api/auth/login"), cell("Inicio de sesion docente/admin; limite de intentos.")],
            [cell("GET /api/auth/students?curso=N"), cell("Directorio minimo para acceso de alumno; publico.")],
            [cell("POST /api/auth/students/quick-login"), cell("Verifica ID y PIN; retorna sesion de alumno.")],
            [cell("GET /api/grumpis/ y /{n_grumpidex}"), cell("Lectura publica del catalogo y ficha de especie.")],
            [cell("POST /api/grumpis/"), cell("Alta de especie; profesor/admin.")],
            [cell("GET, POST /api/admin/students"), cell("Lista y crea alumnos; profesor/admin.")],
            [cell("GET, PUT, PATCH, DELETE /api/admin/students/{id}"), cell("Consulta, reemplazo, cambios parciales y baja de alumno.")],
            [cell("POST /api/admin/students/{id}/adjustments"), cell("Ajusta moneda y energias por deltas.")],
            [cell("PUT /api/admin/students/{id}/pin"), cell("Crea/reemplaza PIN; no retorna el PIN ni su hash.")],
            [cell("GET /api/students/{id}"), cell("Perfil: alumno solo puede leer su propio ID; docente puede leer cualquiera.")],
            [cell("GET /api/students/{id}/grumpis"), cell("Coleccion propia del alumno o consulta de docente/admin.")],
            [cell("GET, POST /api/admin/students/{id}/grumpis"), cell("Lista o asigna una instancia de especie al alumno.")],
            [cell("POST .../{student_grumpi_id}/evolve"), cell("Cambia especie de una instancia propiedad del alumno.")],
            [cell("DELETE .../{student_grumpi_id}"), cell("Retira la instancia de Grumpi de su propietario.")],
        ], [73 * mm, CONTENT_WIDTH - 73 * mm]),
        Spacer(1, 4 * mm),
        paragraph(
            "Las rutas compatibles /api/students/ permiten CRUD docente, "
            "mantienen los alias name/grade y validan datos. Las energias "
            "admiten nueve tipos; las medallas son IDs unicos del 1 al 9; "
            "objetos acepta lista u objeto JSON.",
        ),
        section("5.3 Configuracion y seguridad"),
        data_table([
            [cell("Variable", "TableHeader"), cell("Uso y recomendacion", "TableHeader")],
            [cell("SECRET_KEY"), cell("Firma sesiones. Configure una clave aleatoria de al menos 32 caracteres; no reutilice la clave de desarrollo.")],
            [cell("ADMIN_SETUP_CODE"), cell("Codigo de primera configuracion. El codigo actual de desarrollo es GRUMPIS-AULA-2026; cambielo en produccion.")],
            [cell("BOOTSTRAP_ADMIN_EMAIL / PASSWORD"), cell("Crea el primer admin al arrancar si ambas variables estan definidas; si solo se configura una, el arranque falla.")],
            [cell("BOOTSTRAP_ADMIN_NAME"), cell("Nombre opcional de la cuenta bootstrap; por defecto Administrador.")],
            [cell("DATABASE_URL"), cell("URL SQLAlchemy opcional; sin ella se usa backend/instance/grumpis.db.")],
            [cell("CORS"), cell("El codigo permite actualmente http://localhost:4200; ajuste los origenes antes de publicar.")],
        ], [61 * mm, CONTENT_WIDTH - 61 * mm]),
        callout(
            "<b>Hallazgo de auditoria:</b> aunque el contrato de arquitectura "
            "exige SECRET_KEY configurada, backend/app/config.py ofrece "
            "actualmente una clave de desarrollo por defecto. create_app() "
            "comprueba longitud minima, no aleatoriedad ni entorno. Establezca "
            "una clave privada antes de desplegar; no confie en el valor "
            "incluido en codigo.",
            "alert",
        ),
        paragraph(
            "El acceso de alumno limita intentos a 5 cada 15 minutos por IP y "
            "alumno; login admin a 5 cada 15 minutos; alta inicial a 5 por "
            "hora. Flask-Limiter usa almacenamiento en memoria por defecto: "
            "un despliegue multiproceso debe configurar un almacenamiento "
            "compartido.",
        ),
        section("5.4 Arranque, pruebas y copias"),
        data_table([
            [cell("Tarea", "TableHeader"), cell("Comando desde la carpeta indicada", "TableHeader")],
            [cell("Instalar backend"), cell("cd backend; python -m pip install -r requirements.txt")],
            [cell("Iniciar API"), cell("cd backend; python run.py (puerto 5000)")],
            [cell("Cargar datos de demostracion"), cell("cd backend; python seed.py (solo desarrollo/pruebas)")],
            [cell("Instalar frontend"), cell("cd frontend; npm ci")],
            [cell("Iniciar interfaz"), cell("cd frontend; npm start (Angular en localhost:4200)")],
            [cell("Generar este manual"), cell("Desde la raiz: python docs/generate_manual_pdf.py")],
        ], [53 * mm, CONTENT_WIDTH - 53 * mm]),
        paragraph(
            "La base SQLite por defecto es backend/instance/grumpis.db. "
            "Programe copias de seguridad regulares y almacene la copia en "
            "un destino protegido; con SQLite, realice la copia con la "
            "aplicacion detenida o mediante una herramienta de backup "
            "consistente. En PostgreSQL, use las herramientas propias del "
            "motor. La base incluye datos personales y credenciales hasheadas: "
            "restrinja acceso y retencion.",
        ),
        section("5.5 Estado funcional que debe comunicarse"),
        bullet("<b>Disponible:</b> autenticacion docente/alumno, setup inicial, CRUD del alumnado, PIN hasheado, ajustes, medallas, rol encargado y coleccion de Grumpis."),
        bullet("<b>En desarrollo:</b> tienda (saldo y compras locales), blog/editor (datos de demostracion y sin API), panel de resumen (metricas locales) y ruta de juego."),
        bullet("<b>Produccion:</b> sustituir la clave secreta, el codigo de setup, CORS local y el almacenamiento en memoria del rate limiter."),
        callout(
            "El PDF se genera usando exclusivamente imagenes locales de "
            "frontend/src/assets. El script valida cada archivo con Pillow "
            "antes de maquetarlo y escala las imagenes preservando su proporcion.",
            "tip",
        ),
    ])

    return story


def main():
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    story = build_story()
    document = ManualDocTemplate(OUTPUT)
    document.multiBuild(story)
    if not OUTPUT.is_file() or OUTPUT.stat().st_size == 0:
        raise RuntimeError("The PDF was not generated.")
    print("PDF generado: {}".format(OUTPUT))
    print("Paginas: {}".format(document.page))
    print("Imagenes locales validadas e incluidas: {}".format(len(IMAGES_USED)))
    print("Tamano: {:,} bytes".format(OUTPUT.stat().st_size))


if __name__ == "__main__":
    main()
