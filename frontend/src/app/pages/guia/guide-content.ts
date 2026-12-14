export type GuideBlock =
  | { kind: 'text' | 'heading' | 'note' | 'sourceLabel'; text: string }
  | { kind: 'table'; headers: string[]; rows: string[][] };

export interface GuideSection {
  id: string;
  title: string;
  icon: string;
  blocks: GuideBlock[];
}

export const GUIDE_SECTIONS: GuideSection[] = [
  {
    "id": "intro",
    "title": "INTRODUCCIÓN",
    "icon": "assets/menu/guide.svg",
    "blocks": [
      {
        "kind": "text",
        "text": "La gamificación es una metodología que intenta integrar aspectos vinculados al juego con la educación en el aula."
      },
      {
        "kind": "text",
        "text": "En concreto, este proyecto está basado un sistema de criaturas inventadas, que guarda ciertas similitudes con Pokémon o Temtem. Es decir, un juego que consiste en capturar unas criaturas, superar unos retos e incluso llegar a ser el campeón superando unos retos aún mayores."
      },
      {
        "kind": "text",
        "text": "Tanto para la captura como para superar las diversas pruebas, el alumnado tendrá que ir realizando tareas o actividades, las cuales podremos usar para reforzar o ampliar aquello que hayamos trabajado."
      },
      {
        "kind": "text",
        "text": "Dentro de estas tareas se incluye, también, la lectura de diversos libros, para así poder incluir esta actividad en nuestro plan lector. Siempre, claro está, dándole como recompensa al Grumpi conseguido en miniatura, la medalla que simbolice el reto superado o incluso la copa del vencedor, los cuales irán completando en su ficha de entrenador/a, y así ellos puedan controlar su progreso y el de sus compañeros."
      },
      {
        "kind": "text",
        "text": "Vinculado a todo esto, encontramos los encargados de clase, los cuales persiguen dotar de autonomía y de responsabilidad al alumnado, teniendo como objetivo vigilar la realización de las tareas, el silencio en el aula, que anoten la tarea en la agenda… entre otras. Estos encargados, como no podía ser menos, también están relacionados con el mundo ficticio que presentamos, encontrando así al Team Star, a los profesores, a los entrenadores, los enfermeros y a la policía Grumpi, para el aprendizaje cooperativo; y el limpiador, erudito, responsable, jugador y científico Grumpi, para el orden de clase."
      },
      {
        "kind": "text",
        "text": "Además, para progresar en el juego, evolucionar y combatir con nuestros Grumpis, necesitaremos energía, la cual servirá como moneda de cambio para dichos cometidos, o para aquellos que no estén tan interesados en el juego planteado, podrán canjearla por otras recompensas, tales como tiempo de juego, no copiar enunciados… Esta energía estará vinculada a los diferentes tipos de Grumpi existentes. Se conseguirá semanalmente al trabajar adecuadamente durante toda la semana, atender en clase, realizar sus tareas, etc."
      },
      {
        "kind": "text",
        "text": "Es un proyecto en continuo desarrollo que irá ampliándose poco a poco con más aspectos lúdicos para reforzar el aprendizaje de nuestro alumnado."
      },
      {
        "kind": "heading",
        "text": "INSTRUCCIONES"
      },
      {
        "kind": "text",
        "text": "A continuación, se va a exponer cómo funcionan y cómo utilizar los diversos elementos incluidos en la gamificación."
      }
    ]
  },
  {
    "id": "obtain-energies",
    "title": "1 - Obtención de Energías",
    "icon": "assets/iconEnergies/Rayo2.0.PNG",
    "blocks": [
      {
        "kind": "text",
        "text": "Las energías se conseguirían como recompensa frente a un buen trabajo y actitud en el aula durante toda la semana."
      },
      {
        "kind": "text",
        "text": "Se entregarían el último día lectivo de cada semana. La energía puede ser conseguida realizando las siguientes actividades:"
      },
      {
        "kind": "text",
        "text": "1- Apuntar la tarea en la agenda a diario."
      },
      {
        "kind": "text",
        "text": "2- Traer la tarea hecha todos los días en todas las áreas."
      },
      {
        "kind": "text",
        "text": "3- No tener conflictos en el recreo ni en el aula."
      },
      {
        "kind": "text",
        "text": "4- Estar en silencio y atendiendo durante las explicaciones y durante el trabajo en clase."
      },
      {
        "kind": "text",
        "text": "5- Participar en clase y ayudar a los compañeros y compañeras cuando pueda."
      },
      {
        "kind": "text",
        "text": "Se conseguirá una energía por cada apartado conseguido teniendo como máximo un total de 5 energías semanales. No obstante, hay veces que pueden surgir actividades de investigación no previstas o incluidas en las tarjetas Grumpi, pudiendo premiar al alumnado con energía extra esa semana."
      },
      {
        "kind": "text",
        "text": "La energía tendrá diferentes usos, según la utilidad que queramos darle. Podemos con ella, evolucionar a los Grumpis, consiguiendo de esa manera aumentar el número de criaturas que poseemos y fortalecer a nuestros compañeros. Canjearla como moneda de cambio en la Tienda Grumpi, donde podremos comprar objetos exclusivos para fortalecer a nuestros Grumpi, ayudarnos en los combates o usarla para obtener otro tipo de recompensas, tales como:"
      },
      {
        "kind": "table",
        "headers": [
          "OBJETIVOS A CUMPLIR",
          "CANTIDAD DE ENERGÍAS QUE SE CONSIGUEN"
        ],
        "rows": [
          [
            "No copiar los enunciados durante un día.",
            "25"
          ],
          [
            "15 minutos de juego libre en el aula.",
            "25"
          ],
          [
            "0,5 puntos más en un examen.",
            "35"
          ],
          [
            "Cambiar una clase en la que vayamos bien según la temporalización por juegos.",
            "300 a juntar entre todos los compañeros"
          ],
          [
            "Cambiar una clase en la que vayamos bien según la temporalización por ver una película.",
            "300 a juntar entre todos los compañeros"
          ]
        ]
      },
      {
        "kind": "text",
        "text": "La forma de conseguir la energía, las recompensas, así como el coste de las mismas puede ser modificado según las necesidades e intereses de cada grupo."
      },
      {
        "kind": "text",
        "text": "Cabe indicar, que la energía, va vinculada a los tipos de Grumpi u objetos que queramos conseguir, por ello hemos de pensar y ver qué tipo de energía necesitaremos cada semana, para así poder evolucionar a nuestro Grumpi favorito, poder usar el ataque especial de mi Grumpi en los combates o comprar el objeto que más me interese."
      }
    ]
  },
  {
    "id": "grumpidolares",
    "title": "2 - Grumpidólares.",
    "icon": "assets/grumpidolar/MONEDA_GRUMPI_CARA.png",
    "blocks": [
      {
        "kind": "text",
        "text": "Son una moneda de cambio en una tienda especial, en la que podremos conseguir objetos de combate o comprar energía del tipo que necesitemos."
      },
      {
        "kind": "text",
        "text": "Estas monedas, se consiguen en ciertos momentos en los que los profesores manden alguna tarea extra o de investigación, fuera de las establecidas para conseguir energía."
      },
      {
        "kind": "text",
        "text": "También, se podrán conseguir en las asignaturas de educación física y música."
      },
      {
        "kind": "text",
        "text": "En educación física, podremos conseguir Grumpidólar a través de:"
      },
      {
        "kind": "text",
        "text": "- Realizar el calentamiento correctamente."
      },
      {
        "kind": "text",
        "text": "- Dialogar con respeto para solucionar los problemas que surjan en los juegos de EF."
      },
      {
        "kind": "text",
        "text": "- Traer ropa deportiva y bolsa de aseo completa: jabón y toalla."
      },
      {
        "kind": "text",
        "text": "- Esforzarse en las clases de EF."
      },
      {
        "kind": "text",
        "text": "- Participar adecuadamente en las tareas y juegos de EF: disputar y respetar a los demás."
      },
      {
        "kind": "text",
        "text": "En música se podrán conseguir mediante:"
      },
      {
        "kind": "text",
        "text": "- Traer todos los días el material de música."
      },
      {
        "kind": "text",
        "text": "- Tener una actitud positiva, respetando las normas de convivencia."
      },
      {
        "kind": "text",
        "text": "- Permanecer en silencio para ESCUCHAR y pedir la palabra."
      },
      {
        "kind": "text",
        "text": "- No tocar a destiempo, sigo las instrucciones de la profe."
      },
      {
        "kind": "text",
        "text": "- Hacer las tareas que me mandan y entregarlas a tiempo."
      },
      {
        "kind": "text",
        "text": "- Participar activamente y con ilusión en las actividades."
      },
      {
        "kind": "text",
        "text": "grumpidólar- cara grumpidólar- cruz"
      },
      {
        "kind": "heading",
        "text": "2.1 - Tienda Grumpi / Objetos de combate."
      },
      {
        "kind": "text",
        "text": "Es una tienda especial, cuya moneda de cambio son las Grumpidólar."
      },
      {
        "kind": "text",
        "text": "A partir de estas podremos comprar objetos que luego podremos usar en los combates o intercambiarlas por la energía que necesitemos."
      },
      {
        "kind": "text",
        "text": "Así mismo, los costes por objeto son:"
      },
      {
        "kind": "table",
        "headers": [
          "OBJETO",
          "COSTE"
        ],
        "rows": [
          [
            "Poción",
            "7 Grumpidólares"
          ],
          [
            "Antídoto",
            "5 Grumpidólares"
          ],
          [
            "Despertador",
            "5 Grumpidólares"
          ],
          [
            "Gafas de sol",
            "5 Grumpidólares"
          ],
          [
            "Desfibrilador",
            "5 Grumpidólares"
          ],
          [
            "Extintor",
            "5 Grumpidólares"
          ],
          [
            "Energía Grumpi",
            "10 Grumpidólares"
          ]
        ]
      }
    ]
  },
  {
    "id": "grumpis",
    "title": "3 - Obtención de criaturas",
    "icon": "assets/menu/grumpidex.svg",
    "blocks": [
      {
        "kind": "text",
        "text": "Para capturar un Grumpi, hemos de leer la descripción de “cómo capturarlo”, descrito en cada una de las tarjetas que encontramos en clase o en el presente documento. En ellas veremos retos de las diferentes asignaturas, así como otras diferentes con aspectos lúdicos, como crear juegos, para crear trabajos para el periódico escolar, etc."
      },
      {
        "kind": "text",
        "text": "Una vez realizado el trabajo, se le entregará al profesor y una vez corregido nos dará al Grumpi que hayamos capturado."
      }
    ]
  },
  {
    "id": "evolucion",
    "title": "3.1 - ¿Qué es una evolución? ¿Cómo evoluciono a mis Grumpi?",
    "icon": "assets/menu/grumpidex.svg",
    "blocks": [
      {
        "kind": "text",
        "text": "Los Grumpi son criaturas especiales que tienen la capacidad de cambiar de forma y hacerse más fuerte gracias al esfuerzo de sus entrenadores, este caso, gracias a vuestro trabajo."
      },
      {
        "kind": "text",
        "text": "Al evolucionar, los Grumpi se volverán más fuertes, adoptarán formas variadas y temidas, por lo que nos ayudará a ser cada vez más fuertes y a aumentar nuestro número de Grumpi conseguidos."
      },
      {
        "kind": "text",
        "text": "Para poder evolucionar a un Grumpi, hemos de poseer a la forma básica de la que parten. Además, si tiene más de una evolución he de seguir toda la cadena evolutiva, no puedo saltarme ninguna de ellas, ya que algunos Grumpi cuentan con una evolución, otros con dos e incluso tenemos a Fox que cuenta un mayor número de evoluciones, aunque este es un Grumpi algo especial."
      },
      {
        "kind": "text",
        "text": "La forma de evolucionar a cada Grumpi es diferente, estas se encuentran descritas en la tarjeta de cada uno de los Grumpi."
      },
      {
        "kind": "note",
        "text": "Las fichas ilustradas de criaturas no incluyen sus descripciones en el texto facilitado."
      },
      {
        "kind": "sourceLabel",
        "text": "001 - 004"
      },
      {
        "kind": "sourceLabel",
        "text": "005 - 008"
      },
      {
        "kind": "sourceLabel",
        "text": "009 - 012"
      },
      {
        "kind": "sourceLabel",
        "text": "013 - 016"
      },
      {
        "kind": "sourceLabel",
        "text": "017 - 020"
      },
      {
        "kind": "sourceLabel",
        "text": "LEGEND"
      },
      {
        "kind": "sourceLabel",
        "text": "LEGEND"
      },
      {
        "kind": "sourceLabel",
        "text": "021 - 024"
      },
      {
        "kind": "sourceLabel",
        "text": "LEGEND"
      },
      {
        "kind": "sourceLabel",
        "text": "LEGEND"
      },
      {
        "kind": "sourceLabel",
        "text": "025 - 026"
      },
      {
        "kind": "sourceLabel",
        "text": "029 - 032"
      },
      {
        "kind": "sourceLabel",
        "text": "033 - 036"
      },
      {
        "kind": "sourceLabel",
        "text": "037 - 040"
      },
      {
        "kind": "sourceLabel",
        "text": "041 - 044"
      },
      {
        "kind": "sourceLabel",
        "text": "045 - 048"
      },
      {
        "kind": "sourceLabel",
        "text": "049 - 052"
      },
      {
        "kind": "sourceLabel",
        "text": "053 - 056"
      },
      {
        "kind": "sourceLabel",
        "text": "057 - 060"
      },
      {
        "kind": "sourceLabel",
        "text": "061 - 064"
      },
      {
        "kind": "sourceLabel",
        "text": "065 - 068"
      },
      {
        "kind": "sourceLabel",
        "text": "069 - 072"
      },
      {
        "kind": "sourceLabel",
        "text": "073 - 076"
      },
      {
        "kind": "sourceLabel",
        "text": "077 - 080"
      },
      {
        "kind": "sourceLabel",
        "text": "081 - 084"
      },
      {
        "kind": "sourceLabel",
        "text": "085 - 088"
      },
      {
        "kind": "sourceLabel",
        "text": "089 - 092"
      },
      {
        "kind": "sourceLabel",
        "text": "093 - 098"
      },
      {
        "kind": "sourceLabel",
        "text": "LEGEND"
      },
      {
        "kind": "sourceLabel",
        "text": "LEGEND"
      },
      {
        "kind": "sourceLabel",
        "text": "LEGEND"
      },
      {
        "kind": "sourceLabel",
        "text": "097 - 100"
      },
      {
        "kind": "sourceLabel",
        "text": "LEGEND"
      },
      {
        "kind": "sourceLabel",
        "text": "101 - 104"
      },
      {
        "kind": "sourceLabel",
        "text": "105 - 108"
      },
      {
        "kind": "sourceLabel",
        "text": "109 - 112"
      },
      {
        "kind": "sourceLabel",
        "text": "113 - 116"
      },
      {
        "kind": "sourceLabel",
        "text": "117 - 120"
      },
      {
        "kind": "sourceLabel",
        "text": "√"
      },
      {
        "kind": "sourceLabel",
        "text": "121 - 124"
      },
      {
        "kind": "sourceLabel",
        "text": "125 - 128"
      },
      {
        "kind": "sourceLabel",
        "text": "129 - 132"
      },
      {
        "kind": "sourceLabel",
        "text": "133 - 136"
      },
      {
        "kind": "sourceLabel",
        "text": "137 - 140"
      },
      {
        "kind": "sourceLabel",
        "text": "141 - 144"
      },
      {
        "kind": "sourceLabel",
        "text": "145 - 148"
      },
      {
        "kind": "sourceLabel",
        "text": "149 - 152"
      },
      {
        "kind": "sourceLabel",
        "text": "153 - 158"
      },
      {
        "kind": "sourceLabel",
        "text": "LEGEND"
      },
      {
        "kind": "sourceLabel",
        "text": "LEGEND"
      },
      {
        "kind": "sourceLabel",
        "text": "LEGEND"
      },
      {
        "kind": "sourceLabel",
        "text": "LEGEND"
      },
      {
        "kind": "sourceLabel",
        "text": "159 - 160"
      },
      {
        "kind": "sourceLabel",
        "text": "LEGEND"
      },
      {
        "kind": "sourceLabel",
        "text": "LEGEND"
      }
    ]
  },
  {
    "id": "legendarios",
    "title": "3.2 - ¿Qué son los Grumpi legendarios? ¿Cómo capturarlos?",
    "icon": "assets/menu/legendary.svg",
    "blocks": [
      {
        "kind": "text",
        "text": "Los Grumpi legendarios son las criaturas más fuertes de lo habitual."
      },
      {
        "kind": "text",
        "text": "Con ellas en nuestro poder podremos ganar todos los combates que se nos presenten. Eso si... para poder conseguirlas tendremos que cumplir unos requisitos bastante duros, entre los que incluirán: haber superado cierto número de gimnasios, haber superado la liga Grumpi e incluso tener un número determinado de Grumpi."
      },
      {
        "kind": "text",
        "text": "La descripción de cómo conseguir cada uno, así como los requisitos para poder capturarlos, se encuentran en las tarjetas de estas criaturas."
      },
      {
        "kind": "text",
        "text": "¿Quién se atreve a superar este reto?"
      },
      {
        "kind": "text",
        "text": "¿Quién se hará con todos los Grumpi legendarios?"
      },
      {
        "kind": "note",
        "text": "Las fichas ilustradas de Grumpis legendarios no incluyen texto descriptivo en el volcado."
      },
      {
        "kind": "sourceLabel",
        "text": "GRUMPIS LEGENDARIOS"
      },
      {
        "kind": "sourceLabel",
        "text": "GRUMPIS LEGENDARIOS"
      },
      {
        "kind": "sourceLabel",
        "text": "GRUMPIS LEGENDARIOS"
      },
      {
        "kind": "sourceLabel",
        "text": "GRUMPIS LEGENDARIOS"
      },
      {
        "kind": "sourceLabel",
        "text": "GRUMPIS LEGENDARIOS"
      }
    ]
  },
  {
    "id": "eventos",
    "title": "3.3 - Grumpi especiales y de evento",
    "icon": "assets/menu/event.svg",
    "blocks": [
      {
        "kind": "text",
        "text": "¿QUÉ SON?"
      },
      {
        "kind": "text",
        "text": "Los Grumpi especiales o de evento, son criaturas que se podrán obtener de manera especial o durante un tiempo limitado. Por lo que es muy importante estar atentos a las actualizaciones que nos irán viniendo, ya que si se nos pasa el plazo, ya no podremos conseguirlo de ninguna otra forma."
      },
      {
        "kind": "text",
        "text": "TOP SECRET ¡Que no se os pase ningún Grumpi especial por capturar!"
      },
      {
        "kind": "note",
        "text": "El bloque de Grumpis de evento no incluye fichas descriptivas en el texto facilitado."
      },
      {
        "kind": "sourceLabel",
        "text": "GRUMPIS DE EVENTO CURSO 23/24"
      }
    ]
  },
  {
    "id": "medals",
    "title": "4 - Obtención de medallas",
    "icon": "assets/medals/Medalla1_Agua.jpg",
    "blocks": [
      {
        "kind": "text",
        "text": "Las medallas Grumpi son retos paralelos a la captura de las criaturas."
      },
      {
        "kind": "text",
        "text": "Para poder acceder a ellos se nos pondrán diferentes requisitos."
      },
      {
        "kind": "text",
        "text": "La forma de obtenerlas es similar a la de los Grumpi, en la tarjeta de cada una de ellas se nos indicará cómo acceder a ella y qué hacer para conseguirla. Recordamos que han de ser trabajos lo más originales posibles."
      },
      {
        "kind": "text",
        "text": "Una vez tengamos las 9 medallas podremos acceder a la Liga Grumpi."
      },
      {
        "kind": "note",
        "text": "Las fichas de gimnasios no incluyen su contenido en el texto facilitado."
      },
      {
        "kind": "sourceLabel",
        "text": "GIMNASIOS GRUMPI"
      },
      {
        "kind": "sourceLabel",
        "text": "GIMNASIOS GRUMPI"
      }
    ]
  },
  {
    "id": "league",
    "title": "5 - Liga Grumpi",
    "icon": "assets/menu/trophy.svg",
    "blocks": [
      {
        "kind": "text",
        "text": "Una vez tengamos todas las medallas, podremos demostrar si somos los mejores o las mejores entrenadoras de toda la clase. Para ello, se nos propondrán 4 retos de una mayor complejidad."
      },
      {
        "kind": "text",
        "text": "Para poder acceder a ellos, hemos de haber conseguido las 9 medallas. La forma de superarlos es similar a la de conseguir los Grumpi o las medallas, mediante un reto descrito en la tarjeta del entrenador Pokémon que queramos retar. Cabe indicar, que presentan un mayor nivel de dificultad que el resto de retos."
      },
      {
        "kind": "text",
        "text": "Una vez superada la Liga Grumpi, seremos l@s campeones/as de la clase, por lo que se nos dará como recompensa la copa Grumpi."
      },
      {
        "kind": "text",
        "text": "¿Quién será el primer maestro o maestra Grumpi de clase?"
      },
      {
        "kind": "note",
        "text": "El bloque ilustrado de la Liga no incluye detalles adicionales en el texto facilitado."
      }
    ]
  },
  {
    "id": "combats",
    "title": "6 - Combates Grumpi",
    "icon": "assets/menu/battle.svg",
    "blocks": [
      {
        "kind": "text",
        "text": "Los combates Grumpi, son un minijuego para poder utilizar y darle más uso a nuestras criaturas. En estos, hemos de utilizar diversas destrezas de lógica, calculo y razonamiento para poder superar cada uno de los retos."
      },
      {
        "kind": "text",
        "text": "Es un juego de cartas pensado para dos jugadores, en el que se enfrentarán ambos, usando los Grumpi que ellos seleccionen, con la finalidad de derrotar a los Grumpi de su contrincante. Ganará el primero que se quede sin Grumpi Activos."
      },
      {
        "kind": "heading",
        "text": "¿Cómo se desarrollará el combate?"
      },
      {
        "kind": "heading",
        "text": "1º Fase de preparación"
      },
      {
        "kind": "text",
        "text": "En primer lugar, se lanza una moneda Grumpi al aire para ver quién comenzará seleccionando. Una vez determinado quién comenzará, elegirá de entre los Grumpis que haya conseguido uno, posteriormente, su contrincante elegirá otro de los que haya conseguido.. así consecutivamente hasta que cada uno de ellos haya elegido tres. No vale repetir Grumpi, por eso se hace por turnos."
      },
      {
        "kind": "text",
        "text": "Una vez seleccionados los Grumpi, se buscarán sus cartas en el mazo Grumpi y se colocarán en el tablero boca arriba en la parte de Banco Grumpi. Además, hemos de preparar los objetos de combate de los que dispongamos, así como de las energías que queramos utilizar durante el combate."
      },
      {
        "kind": "text",
        "text": "Tras colocar las cartas y el resto de elementos, se vuelve a lanzar la moneda Grumpi para determinar quién dará comienzo en el enfrentamiento. Una vez determinado, cada uno de jugadores elegirá uno de sus Grumpi en el banquillo y lo colocará como Grumpi activo."
      },
      {
        "kind": "text",
        "text": "Luego, marcaremos la vida de nuestro Grumpi activo en el contador de vida, y dará comienzo la fase de combate."
      },
      {
        "kind": "heading",
        "text": "2º Fase de combate."
      },
      {
        "kind": "text",
        "text": "Cada ronda, se lanzará una moneda al aire para ver quién jugará primero en ese turno, excepto, cuando un jugador use ciertas habilidades como atacar primero, que entonces, será él o ella quién dará comienzo en en el enfrentamiento."
      },
      {
        "kind": "text",
        "text": "El combate se desarrollará por turnos. En primer lugar, el jugador que ganó el lanzamiento para comenzar en el combate, elegirá un ataque de la carta de su Grumpi o el objeto que quiera utilizar, aplicando el efecto de dicho ataque u objeto en su adversario o en sí mismo."
      },
      {
        "kind": "text",
        "text": "Si esa habilidad hace daño, se resta esa cantidad de salud del contador de vida. Por otro lado, si la habilidad aplica un efecto secundario, se colocará la carta de dicho efecto en el lugar indicado en el tablero. Hemos de tener en cuenta estos efectos a lo largo del combate. Hay ataques que solamente restan salud, ataques que solo aplican efectos y otros que hacen ambas funciones."
      },
      {
        "kind": "text",
        "text": "Una vez haya terminado el turno del primer jugador, pasará a ser el lugar del segundo para realizar su ataque."
      },
      {
        "kind": "text",
        "text": "Cuando ambos jugadores hayan realizado sus acciones, se acabará la ronda y, como se indicaba, se volverá a lanzar la moneda para determinar nuevamente quién comenzará en la siguiente ronda."
      },
      {
        "kind": "text",
        "text": "Recordar, nuevamente, que hay ataques que nos permiten ser los primeros en atacar, por lo que no necesitaremos lanzar moneda esa ronda."
      },
      {
        "kind": "text",
        "text": "Una vez finalizada la ronda, los objetos y energía utilizada se retiran del tablero, para que no se mezclen con los que se puedan usar en futuras rondas."
      },
      {
        "kind": "heading",
        "text": "3º Tipos de ataques."
      },
      {
        "kind": "text",
        "text": "Todos los Grumpi cuentan con dos ataques. Un ataque básico que no cuesta energía usarlo, y un ataque cargado, para el cual, necesitaremos pagar la cantidad de energía."
      },
      {
        "kind": "text",
        "text": "Para usar un ataque cargado, dejaremos la energía del tipo requerido sobre el tablero, y realizaremos la acción que indique dicho ataque. Si no dispongo de energías de ese tipo o se me han agotado, no podré utilizar dicho ataque."
      },
      {
        "kind": "heading",
        "text": "4º Estados alterados."
      },
      {
        "kind": "text",
        "text": "Son estados que alteran el rumbo normal del juego. Entre ellas encontramos:"
      },
      {
        "kind": "text",
        "text": "- Confusión: Al utilizar un ataque con la habilidad de confundir, el Grumpi afectado pierde el turno. En su segundo turno lanza una moneda. Cara: Desaparece la confusión y realiza el ataque. Cruz: Recibe el daño el propio Grumpi. Si el Grumpi muere, desaparece este estado."
      },
      {
        "kind": "text",
        "text": "- Paralizar: Al utilizar un ataque con la habilidad de paralizar, el Grumpi afectado pierde el turno. En el siguiente turno lanza una moneda. Cara: Desaparece la parálisis y realiza el ataque. Cruz: Pierde el turno. Si el Grumpi muere, desaparece este estado."
      },
      {
        "kind": "text",
        "text": "- Veneno: Al utilizar un ataque con la habilidad de envenenar, el Grumpi objetivo queda envenenado. El veneno resta salud al Grumpi cada turno. El daño que resta viene de multiplicar el número indicado por x10. Este estado solo deja de hacer efecto cuando usemos un antídoto o cuando el Grumpi muera."
      },
      {
        "kind": "text",
        "text": "- Cegar: Al utilizar un ataque con la habilidad de cegar, el Grumpi afectado pierde el siguiente turno."
      },
      {
        "kind": "text",
        "text": "- Quemadura: Al utilizar un ataque con la habilidad de quemar, el Grumpi afectado recibe X puntos de daño por turno. El daño que resta viene de multiplicar el número indicado por x10. Este estado solo deja de hacer efecto cuando usemos un extintor o cuando el Grumpi muera."
      },
      {
        "kind": "text",
        "text": "- Atacar primero: Permite atacar en primer lugar en el siguiente turno."
      },
      {
        "kind": "text",
        "text": "- Curar: El Grumpi se cura 10 puntos de salud. Si por el contrario al lado nos aparece el icono de un recuadro con un número indicado, significa que se cura 10 x cada número que aparezca."
      },
      {
        "kind": "text",
        "text": "- Protegerse: Ignora el siguiente ataque del Grumpi contrario, por lo que no recibe daño este turno."
      },
      {
        "kind": "text",
        "text": "- Turno extra: Vuelve a jugar de nuevo. No puede volver a usar el ataque de ganar un turno extra dos veces seguidas."
      },
      {
        "kind": "heading",
        "text": "5º Otros efectos y ataques especiales."
      },
      {
        "kind": "text",
        "text": "Algunos ataques no nos dejan un estado alterado, pero sí tienen alguna función adicional. Entre estos, encontramos:"
      },
      {
        "kind": "text",
        "text": "- Lanzar moneda: Se lanza una moneda al aire tantas veces como indique el ataque. Hace el daño por tantas caras como saque."
      },
      {
        "kind": "text",
        "text": "- Teletransporte: Se cambia el Grumpi activo en combate por otro Grumpi del banquillo. Mantiene los estados alterados que tuviera."
      },
      {
        "kind": "text",
        "text": "- Copión: Copia el ataque más poderoso del Grumpi rival."
      },
      {
        "kind": "heading",
        "text": "6º Objetos de combate."
      },
      {
        "kind": "text",
        "text": "Durante mi turno, puedo elegir en lugar de atacar, utilizar un objeto que me ayude en el combate. Esta acción cuenta como un ataque, por lo que no puedo usar un objeto y atacar en el mismo turno."
      },
      {
        "kind": "text",
        "text": "Estos objetos son:"
      },
      {
        "kind": "text",
        "text": "- Poción: Restaura 80 de salud del Grumpi que seleccionemos."
      },
      {
        "kind": "text",
        "text": "- Antídoto: Elimina el estado de veneno del Grumpi."
      },
      {
        "kind": "text",
        "text": "- Extintor: Elimina el estado quemadura del Grumpi."
      },
      {
        "kind": "text",
        "text": "- Gafas de sol: Elimina el estado ceguera."
      },
      {
        "kind": "text",
        "text": "- Despertador: Elimina el estado confusión."
      },
      {
        "kind": "text",
        "text": "- Desfibrilador: Elimina el estado paralizar."
      },
      {
        "kind": "heading",
        "text": "7º Final del combate."
      },
      {
        "kind": "text",
        "text": "Ganará el combate el primer entrenador que derrote a los Grumpi de su rival, es decir, que haga que todos ellos lleguen a 0 sus puntos de salud."
      },
      {
        "kind": "text",
        "text": "Una vez acabado el combate, se le indicará al profesor quién fue el vencedor y este recibirá una marca de combate que pegará en su ficha de entrenador, la cual es necesaria para evolucionar o mejorar algunos Grumpi."
      },
      {
        "kind": "text",
        "text": "Por otro lado, los objetos y la energía utilizada se le entregarán al profesor o profesora para que los guarde."
      },
      {
        "kind": "text",
        "text": "¿Serás tú quién gane más combates de clase?"
      },
      {
        "kind": "note",
        "text": "La lámina de estados alterados y acciones no incluye detalles adicionales en el texto facilitado."
      },
      {
        "kind": "text",
        "text": "ESTADOS ALTERADOS Y ACCIONES GRUMPI"
      }
    ]
  },
  {
    "id": "grumpi-legend",
    "title": "7 - Leyenda de la tarjeta Grumpi",
    "icon": "assets/menu/guide.svg",
    "blocks": [
      {
        "kind": "note",
        "text": "El bloque de la leyenda de la tarjeta no incluye texto descriptivo en el volcado."
      }
    ]
  },
  {
    "id": "descansos",
    "title": "8 - Descansos activos",
    "icon": "assets/menu/rest.svg",
    "blocks": [
      {
        "kind": "text",
        "text": "Los descansos activos son tareas o actividades que nos permiten salir de la rutina de trabajo para airear nuestros pensamientos y poder volver a nuestro trabajo con más energía."
      },
      {
        "kind": "text",
        "text": "Estos se llevarán a cabo cuando haya acabado la tarea o cuando me sienta muy frustrado y no sepa por donde seguir en ella, pudiendo tomarme un descanso para volver con más energía al trabajo."
      },
      {
        "kind": "text",
        "text": "Una vez que cumpla uno de estos requisitos iré a la mesa del profesor o profesora y le indicaré que quiero una tarjeta de descanso activo. Estas se darán al azar, para evitar que siempre elijan la misma actividad en el descanso."
      },
      {
        "kind": "text",
        "text": "En estas tarjetas, se describe el título de de la actividad, cómo la llevamos a cabo y el tiempo que puedo estar haciéndola si es en un descanso para recargar pilas, o por sí es un descanso tras haber acabado la tarea."
      },
      {
        "kind": "text",
        "text": "Entre estos descansos encontramos:"
      },
      {
        "kind": "note",
        "text": "Las tarjetas de descansos activos no incluyen sus descripciones en el texto facilitado."
      },
      {
        "kind": "sourceLabel",
        "text": "DESCANSOS ACTIVOS"
      }
    ]
  },
  {
    "id": "lectura",
    "title": "9 - Carrera lectora",
    "icon": "assets/menu/guide.svg",
    "blocks": [
      {
        "kind": "text",
        "text": "Dentro del plan lector de nuestro aula tenemos como requisito el leer al menos 300 páginas por trimestre, que pueden estar divididas en 3 libros de 100 páginas, dos libros de 150, un libro de 200 y otro de 100; o 1 libro de 300."
      },
      {
        "kind": "text",
        "text": "Para ambientarlo a nuestros Grumpi, hemos creado un ampara a través del cual iremos avanzando cuando vayamos leyendo. Cada apartado del mapa corresponde con 100 páginas."
      },
      {
        "kind": "text",
        "text": "Una vez que hayamos llegado al final del recorrido, nos encontraremos con la Torre de Batalla, en la que entrarán los lectores más ávidos de la clase. Por cada 100 páginas leídas, extra a las obligatorias de clase, se irá ascendiendo por estos niveles hasta llegar a la cima y poder alzarse como el Campeón o Campeona lectora Grumpi de la clase."
      },
      {
        "kind": "text",
        "text": "Indicar, que al mejor o los mejores lectores de clase, al final de curso se les dará una recompensa bastante especial ¿Serás tú, el afortunado o afortunada?"
      },
      {
        "kind": "note",
        "text": "El mapa de la carrera lectora no incluye sus detalles gráficos en el texto facilitado."
      },
      {
        "kind": "sourceLabel",
        "text": "Mapa carrera lectora grumpi"
      }
    ]
  },
  {
    "id": "encargados",
    "title": "10 - Encargados Grumpi.",
    "icon": "assets/menu/team.svg",
    "blocks": [
      {
        "kind": "text",
        "text": "En clase encontramos dos tipos de encargados. Por un lado, los encargados del orden de la clase, los cuales vigilan y cuidan por ciertos aspectos generales de la clase. Por otro lado, los encargados de grupo, que tienen diversas funciones dentro de cada equipo. Ambos roles van cambiando semanalmente."
      },
      {
        "kind": "heading",
        "text": "10.1 - Encargados del orden de la clase:"
      },
      {
        "kind": "heading",
        "text": "Responsable Grumpi."
      },
      {
        "kind": "text",
        "text": "Se coloca al final de la fila y vigila que se suba y baje correctamente."
      },
      {
        "kind": "text",
        "text": "Cierra la puerta al salir y apaga la luz."
      },
      {
        "kind": "text",
        "text": "Controla la decoración."
      },
      {
        "kind": "heading",
        "text": "Erudito/a Grumpi"
      },
      {
        "kind": "text",
        "text": "Vigila que la biblioteca de aula esté ordenada, limpia y cuidada. Además, serán los responsables del mueble de material de clase."
      },
      {
        "kind": "heading",
        "text": "Jugadores Grumpi"
      },
      {
        "kind": "text",
        "text": "Son los responsables del rincón de juegos."
      },
      {
        "kind": "text",
        "text": "Vigilan que esté ordenado y que se cuide el material que hay."
      },
      {
        "kind": "heading",
        "text": "Científico Grumpi"
      },
      {
        "kind": "text",
        "text": "Vigilan que el rincón TIC esté correcto, con los recursos apagados y bien cuidados. Revisan que la pizarra digital esté apagada."
      },
      {
        "kind": "heading",
        "text": "Limpiadores Grumpi"
      },
      {
        "kind": "text",
        "text": "Vigilan que la clase esté limpia, ordenada y recogida. Se encargan, también, de que el rincón del a calma esté en orden."
      },
      {
        "kind": "heading",
        "text": "10.2 - Encargados de equipo:"
      },
      {
        "kind": "heading",
        "text": "Policía Grumpi"
      },
      {
        "kind": "text",
        "text": "Vigila que haya silencio en su grupo y avisa de los conflictos que puedan darse en este."
      },
      {
        "kind": "heading",
        "text": "Enfermero/a Grumpi"
      },
      {
        "kind": "text",
        "text": "Se encarga de repartir, recoger y vigilar el material de clase, así como de que sus compañeros cuiden su material."
      },
      {
        "kind": "heading",
        "text": "Profesor/a Grumpi"
      },
      {
        "kind": "text",
        "text": "Se encarga de mediar entre los compañeros y comunica los datos obtenidos por los encargados al profesor/a."
      },
      {
        "kind": "heading",
        "text": "Team Star"
      },
      {
        "kind": "text",
        "text": "Revisa durante los últimos 5 minutos de cada sesión, que sus compañeros hayan apuntado la tarea en la agenda (incluso si la hicieron en clase)."
      },
      {
        "kind": "heading",
        "text": "Entrenador Grumpi"
      },
      {
        "kind": "text",
        "text": "Revisan al inicio de cada clase, que los compañeros hayan realizado correctamente la tarea."
      }
    ]
  },
  {
    "id": "mapas",
    "title": "11 - Mapas Grumpi",
    "icon": "assets/menu/map.svg",
    "blocks": [
      {
        "kind": "text",
        "text": "En clase trabajamos por equipos. Cada uno de los equipos tiene asociado un mapa de un ecosistema diferente, el cual será su referente en el avance del curso."
      },
      {
        "kind": "text",
        "text": "Los mapas están compuestos por 5 casillas, e irán avanzando semanalmente por cada una de ellas. Por lo que todos podrán pasar por los diferentes ecosistemas a lo largo del curso."
      },
      {
        "kind": "text",
        "text": "Encontramos cinco mapas: Gélido, Volcán, Desierto, Océano, Bosque y cielo."
      },
      {
        "kind": "text",
        "text": "Los mapas, nos indican las tareas que puedo desarrollar esa semana."
      },
      {
        "kind": "text",
        "text": "En las casillas que solo hay decoración, podremos capturar a nuestros Grumpi, quedando limitado a la consecución de 3 Grumpi entre las dos semanas que duran. (Las dos primeras casillas) En las casillas que aparece la tienda Grumpi, podremos canjear nuestros Grumpidólares o energía por las recompensas que queramos en la tienda. Además, puedo evolucionar a dos Grumpi. (Tercera casilla) En las casillas que aparece el Gimnasio Grumpi, puedo conseguir la medalla que me toque. Queda limitado a la consecución de una medalla, salvo excepciones indicadas por el profesor. (Cuarta casilla) En las casillas que aparece el Hospital Grumpi, puedo realizar combates con el juego elaborado para ello (solo hay uno para el aula), y puedo evolucionar a un Grumpi.(Quinta casilla) Una vez superado el mapa, se pasarán los avatares a otro mapa y se volverá a empezar en un ecosistema diferente."
      },
      {
        "kind": "text",
        "text": "Si no he entregado el trabajo en el tiempo establecido para ello, tendré que esperarme hasta estar en la casilla correspondiente de nuevo."
      },
      {
        "kind": "note",
        "text": "Los mapas ilustrados no incluyen sus detalles gráficos en el texto facilitado."
      },
      {
        "kind": "sourceLabel",
        "text": "FIN"
      }
    ]
  }
];
