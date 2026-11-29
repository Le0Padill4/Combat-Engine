Feature: Un ganador ajeno no puede convertirse en una identidad valida
  Scenario: El antiguo centinela coincide con un participante
    Given un participante cuyo ID coincide con el antiguo string centinela
    When el adaptador recibe un ganador que es un tercer objeto
    Then lanza invalid_argument antes de producir un evento
    And no se registra ninguna victoria ni empate sustituto
