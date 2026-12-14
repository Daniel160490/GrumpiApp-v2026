export interface GuideVisual {
  src: string;
  caption: string;
  fullSize?: boolean;
}

export interface GuideVisualGroup {
  after: number;
  images: GuideVisual[];
}

const card = (file: string, label: string): GuideVisual => ({
  src: `assets/grumpis/howToGetGrumpis/${file}`,
  caption: `Grumpi ${label}`,
  fullSize: true
});

export const GUIDE_GRUMPI_CARDS: GuideVisual[] = [
  ...Array.from({ length: 160 }, (_, index) => {
    const number = String(index + 1).padStart(3, '0');
    const file = index === 0 ? '_001._1.jpg' : index < 5 ? `${number}.png` : `${number}.1.png`;
    return card(file, number);
  }),
  ...Array.from({ length: 5 }, (_, index) => card(`E${index + 1}.1.png`, `E${index + 1}`)),
  card('E5.2.png', 'E5 (2/2)')
];

export const GUIDE_VISUALS: Record<string, GuideVisualGroup[]> = {
  intro: [{ after: 1, images: [
    { src: 'assets/backgrounds/kids.png', caption: 'Ilustración del aula Grumpi' },
    { src: 'assets/grumpis/general/001.1.png', caption: 'Una criatura Grumpi' }
  ] }],
  'obtain-energies': [{ after: 1, images: [
    { src: 'assets/iconEnergies/Agua2.0.PNG', caption: 'Energía de Agua' },
    { src: 'assets/iconEnergies/Fuego2.0.PNG', caption: 'Energía de Fuego' },
    { src: 'assets/carteleria/tiposEnergia.png', caption: 'Tipos de energía Grumpi' }
  ] }],
  grumpidolares: [
    { after: 0, images: [
      { src: 'assets/grumpidolar/MONEDA_GRUMPI_CARA.png', caption: 'Cara del Grumpidólar' },
      { src: 'assets/grumpidolar/MONEDA_GRUMPI_CRUZ.png', caption: 'Cruz del Grumpidólar' }
    ] },
    { after: 17, images: [
      { src: 'assets/carteleria/TIENDA_OBJETOSCOMBATE.png.png', caption: 'Tienda de objetos de combate' }
    ] }
  ],
  grumpis: [{ after: 0, images: [
    { src: 'assets/grumpis/general/001.1.png', caption: 'Una criatura Grumpi' },
    { src: 'assets/carteleria/Instrucciones de carta Grumpi.1.png.png', caption: 'Partes de una tarjeta Grumpi' }
  ] }],
  evolucion: [],
  legendarios: [{ after: 0, images: [
    { src: 'assets/menu/legendary.svg', caption: 'Grumpis legendarios' },
    card('159.1.png', '159')
  ] }],
  eventos: [{ after: 1, images: [
    ...GUIDE_GRUMPI_CARDS.slice(160)
  ] }],
  medals: [{ after: 1, images: [
    { src: 'assets/gimnasios/Medalla1_Agua.jpg', caption: 'Gimnasio de Agua', fullSize: true },
    { src: 'assets/gimnasios/Medalla2_Tierra.jpg', caption: 'Gimnasio de Tierra', fullSize: true },
    { src: 'assets/gimnasios/Medalla3_Vida.jpg', caption: 'Gimnasio de Vida', fullSize: true },
    { src: 'assets/gimnasios/Medalla4_Fuego.jpg', caption: 'Gimnasio de Fuego', fullSize: true },
    { src: 'assets/gimnasios/Medalla5_Aire.jpg', caption: 'Gimnasio de Aire', fullSize: true },
    { src: 'assets/gimnasios/Medalla6_Rayo.jpg', caption: 'Gimnasio de Rayo', fullSize: true },
    { src: 'assets/gimnasios/Medalla7_Normal.jpg', caption: 'Gimnasio Normal', fullSize: true },
    { src: 'assets/gimnasios/Medalla8_Oscuridad.jpg', caption: 'Gimnasio de Oscuridad', fullSize: true },
    { src: 'assets/gimnasios/Medalla9_Luz.png', caption: 'Gimnasio de Luz', fullSize: true }
  ] }],
  league: [{ after: 1, images: [
    { src: 'assets/liderGym/Layla.png', caption: 'Layla', fullSize: true },
    { src: 'assets/liderGym/Limbo.png', caption: 'Limbo', fullSize: true },
    { src: 'assets/liderGym/Lucy.png', caption: 'Lucy', fullSize: true },
    { src: 'assets/liderGym/Marco.png', caption: 'Marco', fullSize: true }
  ] }],
  combats: [
    { after: 0, images: [
      { src: 'assets/menu/battle.svg', caption: 'Combates Grumpi' },
      { src: 'assets/carteleria/objCombate.png', caption: 'Objetos de combate' }
    ] },
    { after: 19, images: [
      { src: 'assets/carteleria/estados_alterados.jpg', caption: 'Estados alterados y acciones Grumpi' }
    ] }
  ],
  'grumpi-legend': [{ after: 0, images: [
    { src: 'assets/carteleria/Instrucciones de carta Grumpi.1.png.png', caption: 'Partes de una tarjeta Grumpi' }
  ] }],
  descansos: [{ after: 4, images: [
    { src: 'assets/descansos/artista.png', caption: 'Artista', fullSize: true },
    { src: 'assets/descansos/ayudante.png', caption: 'Ayudante', fullSize: true },
    { src: 'assets/descansos/cazadorGrumpi.png', caption: 'Cazador Grumpi', fullSize: true },
    { src: 'assets/descansos/constructor.png', caption: 'Constructor', fullSize: true },
    { src: 'assets/descansos/jugador.png', caption: 'Jugador', fullSize: true },
    { src: 'assets/descansos/lanzador.png', caption: 'Lanzador', fullSize: true },
    { src: 'assets/descansos/lector.png', caption: 'Lector', fullSize: true },
    { src: 'assets/descansos/mimica.png', caption: 'Mímica', fullSize: true },
    { src: 'assets/descansos/observador.png', caption: 'Observador', fullSize: true },
    { src: 'assets/descansos/origami.png', caption: 'Origami', fullSize: true },
    { src: 'assets/descansos/robot.png', caption: 'Robot', fullSize: true },
    { src: 'assets/descansos/saludofilo.png', caption: 'Saludófilo', fullSize: true },
    { src: 'assets/descansos/sinDeberes.png', caption: 'Sin deberes', fullSize: true },
    { src: 'assets/descansos/tiempoLibre.png', caption: 'Tiempo libre', fullSize: true },
    { src: 'assets/descansos/tiempoOrdenar.png', caption: 'Tiempo para ordenar', fullSize: true },
    { src: 'assets/descansos/yoga.png', caption: 'Yoga', fullSize: true }
  ] }],
  lectura: [{ after: 1, images: [
    { src: 'assets/carreraLectora/CarreraLectoraCompleto.png', caption: 'Mapa de la carrera lectora Grumpi' }
  ] }],
  encargados: [
    { after: 1, images: [
      { src: 'assets/encargados/_Encargado1_ResponsableGrumpi._1.jpg', caption: 'Responsable Grumpi' },
      { src: 'assets/encargados/_Encargado2_EruditoGrumpi._1.jpg', caption: 'Erudito/a Grumpi' },
      { src: 'assets/encargados/_Encargado3_JugadorGrumpi._1.jpg', caption: 'Jugadores Grumpi' },
      { src: 'assets/encargados/_Encargado4_CientíficoGrumpi._1.jpg', caption: 'Científico Grumpi' },
      { src: 'assets/encargados/_Encargado5_LimpiadorGrumpi._1.jpg', caption: 'Limpiadores Grumpi' }
    ] },
    { after: 15, images: [
      { src: 'assets/encargados/Encargado2_policíaGrumpiCooperativo.1.png', caption: 'Policía Grumpi' },
      { src: 'assets/encargados/Encargado3_enfermeroGrumpiCooperativo.1.png', caption: 'Enfermero/a Grumpi' },
      { src: 'assets/encargados/Encargado4_profesorGrumpiCooperativo.1.png', caption: 'Profesor/a Grumpi' },
      { src: 'assets/encargados/Encargado5_TeamStarCooperativo.1.png', caption: 'Team Star' },
      { src: 'assets/encargados/Encargado1_entrenadorGrumpiCooperativo.1.png', caption: 'Entrenador Grumpi' }
    ] }
  ],
  mapas: [{ after: 1, images: [
    { src: 'assets/mapas/bosque_desierto.png', caption: 'Mapas de Bosque y Desierto' },
    { src: 'assets/mapas/volcan_oceano.png', caption: 'Mapas de Volcán y Océano' },
    { src: 'assets/mapas/gelido_cielo.png', caption: 'Mapas de Gélido y Cielo' }
  ] }]
};
