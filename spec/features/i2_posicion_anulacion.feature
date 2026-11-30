Feature: Posición y anulación en el motor integrado
  Scenario: Anular un combate presente en la ventana de historial
    Given un combate registrado con una clave externa no nula
    When se anula usando su identificador interno
    Then se revierten el ranking y las estadísticas
    And la misma clave externa puede utilizarse nuevamente

  Scenario: El combate ya fue expulsado de la ventana
    Given un combate registrado que ya no está en el historial acotado
    When se intenta anular su identificador
    Then no se modifican los resultados y su clave sigue reservada

  Scenario: Operaciones mixtas con dos candidatos de historial
    Given motores con historial circular y lista enlazada
    When reciben una secuencia reproducible de altas, combates, anulaciones y consultas
    Then cada respuesta coincide con la referencia lenta de listas
    And se mantienen los invariantes de ambas variantes
