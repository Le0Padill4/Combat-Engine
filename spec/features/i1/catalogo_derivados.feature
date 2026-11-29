Feature: Catalogo de los cuatro personajes existentes
  Scenario: Resolver un ID conserva el tipo dinamico
    Given los IDs personaje-1 a personaje-4 del juego existente
    When se crea un combatiente desde el catalogo de I1
    Then su tipo concreto corresponde a Sexitar, Francois, Leo2 o Leo1
    And sus atributos y habilidades coinciden con el perfil registrado

  Scenario: Cada combate recibe una instancia independiente
    Given dos instancias creadas a partir del mismo ID
    When cambia la vida o KI de una instancia
    Then la otra instancia y el perfil original conservan su estado

  Scenario: ID desconocido
    When se solicita crear un ID ausente
    Then se rechaza sin fabricar un Personaje base sustituto
