Feature: Integración de registro, combate y resultados
  Scenario: Registrar una victoria completa una sola vez
    Given dos perfiles sintéticos registrados con identificadores distintos
    When combaten con acciones válidas y se alcanza un ganador
    Then el historial, el ranking y las estadísticas registran el resultado una sola vez
  Scenario: Rechazar una identidad o acción inválida antes de mutar
    Given una solicitud con identidad desconocida, repetida o no coincidente
    When se intenta ejecutar la secuencia
    Then se rechaza antes de modificar combatientes o resultados
  Scenario: No registrar combates que no terminan
    Given dos combatientes registrados
    When se agotan las acciones antes de finalizar la pelea
    Then no se modifica el historial ni las estadísticas
